import bcrypt from 'bcryptjs';
import { prisma } from '../utils/prisma.js';
import { signToken } from '../utils/jwt.js';
import { httpError, omitPassword, serialize, shortId } from '../utils/helpers.js';
import { getUserPermissionCodes } from './permission.service.js';
import { writeAudit } from './audit.service.js';
import type { AuthUser } from '../types/express/index.js';

async function toAuthUser(userId: string): Promise<AuthUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw httpError(401, 'User not found');
  const permissions = await getUserPermissionCodes(user.id);

  return {
    id: user.id,
    organisationId: user.organisationId,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    email: user.email,
    department: user.department,
    permissions
  };
}

async function buildSessionPayload(
  userId: string,
  meta?: { ipAddress?: string; auditAction?: string; auditSummary?: string }
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { organisation: true }
  });
  if (!user) throw httpError(401, 'User not found');
  if (user.status !== 'active') throw httpError(403, 'User account is not active');
  if (user.organisation.status !== 'active') {
    throw httpError(403, 'Organisation account is not active');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() }
  });

  const authUser = await toAuthUser(user.id);
  const token = signToken(authUser);

  await writeAudit({
    user: authUser,
    action: meta?.auditAction || 'login',
    module: 'auth',
    summary: meta?.auditSummary || `User ${user.username} logged in`,
    ipAddress: meta?.ipAddress
  });

  const freshUser = await prisma.user.findUnique({ where: { id: user.id } });

  return {
    token,
    user: serialize(omitPassword(freshUser || user)),
    organisation: serialize(user.organisation),
    permissions: authUser.permissions
  };
}

export async function login(
  username: string,
  password: string,
  meta?: { ipAddress?: string; userAgent?: string }
) {
  const user = await prisma.user.findFirst({
    where: { username, status: 'active' },
    include: { organisation: true }
  });
  if (!user) throw httpError(401, 'Invalid username or password');

  const ok = await bcrypt.compare(password, user.passwordHash);
  await prisma.loginHistory.create({
    data: {
      id: shortId('lgh'),
      userId: user.id,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      success: ok
    }
  });
  if (!ok) throw httpError(401, 'Invalid username or password');
  if (user.organisation.status !== 'active') {
    throw httpError(403, 'Organisation account is not active');
  }

  // MFA can be added later; Phase 0 returns a full session immediately.
  return buildSessionPayload(user.id, { ipAddress: meta?.ipAddress });
}

export async function me(user: AuthUser) {
  const row = await prisma.user.findUnique({
    where: { id: user.id },
    include: {
      organisation: true,
      userRoles: { include: { role: true } }
    }
  });
  if (!row) throw httpError(404, 'User not found');
  const permissions = await getUserPermissionCodes(user.id);

  const profile = serialize(omitPassword(row));
  return {
    ...(typeof profile === 'object' && profile !== null ? (profile as Record<string, unknown>) : {}),
    permissions,
    organisation: serialize(row.organisation)
  };
}
