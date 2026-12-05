import bcrypt from 'bcryptjs';
import { prisma } from '../utils/prisma.js';
import { httpError, omitPassword, requireString, serialize, shortId } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';

async function loadUser(organisationId: string, id: string) {
  const row = await prisma.user.findFirst({
    where: { id, organisationId },
    include: {
      userRoles: { include: { role: true } }
    }
  });
  if (!row) throw httpError(404, 'User not found');
  return row;
}

export async function listUsers(user: AuthUser) {
  const rows = await prisma.user.findMany({
    where: { organisationId: user.organisationId },
    include: {
      userRoles: { include: { role: true } }
    },
    orderBy: { fullName: 'asc' }
  });
  return serialize(rows.map((u) => omitPassword(u)));
}

export async function getUser(actor: AuthUser, id: string) {
  return serialize(omitPassword(await loadUser(actor.organisationId, id)));
}

export async function createUser(actor: AuthUser, body: Record<string, any>) {
  const username = requireString(body.username, 'username').toLowerCase();
  const fullName = requireString(body.full_name || body.fullName, 'full_name');
  const role = requireString(body.role, 'role');
  const password = requireString(body.password, 'password');

  if (role === 'system_admin' && actor.role !== 'system_admin') {
    throw httpError(403, 'Only system admins can assign the system_admin role');
  }

  const roleRow = await prisma.role.findFirst({
    where: {
      code: role,
      OR: [{ organisationId: actor.organisationId }, { organisationId: null }]
    }
  });
  if (!roleRow) throw httpError(400, 'Invalid role');

  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const created = await prisma.user.create({
      data: {
        id: shortId('usr'),
        organisationId: actor.organisationId,
        username,
        passwordHash,
        fullName,
        role,
        email: body.email || null,
        phone: body.phone || null,
        department: body.department || null,
        createdById: actor.id,
        userRoles: { create: [{ roleId: roleRow.id }] }
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'users',
      entityType: 'User',
      entityId: created.id,
      summary: `Created user ${username}`
    });
    return serialize(omitPassword(await loadUser(actor.organisationId, created.id)));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Username already exists');
    throw err;
  }
}

export async function updateUser(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.user.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'User not found');

  const data: Record<string, unknown> = { updatedById: actor.id };
  if (body.full_name != null || body.fullName != null) {
    data.fullName = String(body.full_name || body.fullName).trim();
  }
  if (body.email !== undefined) data.email = body.email || null;
  if (body.phone !== undefined) data.phone = body.phone || null;
  if (body.department !== undefined) data.department = body.department || null;
  if (body.status != null) data.status = body.status;
  if (body.password) {
    data.passwordHash = await bcrypt.hash(String(body.password), 10);
  }
  if (body.role) {
    const nextRole = String(body.role);
    if (nextRole === 'system_admin' && actor.role !== 'system_admin') {
      throw httpError(403, 'Only system admins can assign the system_admin role');
    }
    const roleRow = await prisma.role.findFirst({
      where: {
        code: nextRole,
        OR: [{ organisationId: actor.organisationId }, { organisationId: null }]
      }
    });
    if (!roleRow) throw httpError(400, 'Invalid role');
    data.role = nextRole;
    await prisma.userRole.deleteMany({ where: { userId: id } });
    await prisma.userRole.create({ data: { userId: id, roleId: roleRow.id } });
  }

  await prisma.user.update({
    where: { id },
    data: data as any
  });

  const updated = await loadUser(actor.organisationId, id);
  await writeAudit({
    user: actor,
    action: 'update',
    module: 'users',
    entityType: 'User',
    entityId: id,
    summary: `Updated user ${existing.username}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>,
    ...(body.password ? { changes: { password: { from: null, to: '(changed)' } } } : {})
  });
  return serialize(omitPassword(updated));
}
