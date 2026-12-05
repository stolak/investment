import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt.js';
import { prisma } from '../utils/prisma.js';
import * as permissionService from '../services/permission.service.js';

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const tokenUser = verifyToken(header.slice(7));

    // Live revalidation: never trust JWT role/status alone (demotion / disable / org suspend).
    const dbUser = await prisma.user.findFirst({
      where: { id: tokenUser.id },
      select: {
        id: true,
        status: true,
        role: true,
        organisationId: true,
        organisation: { select: { status: true } }
      }
    });

    if (!dbUser) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    if (dbUser.status !== 'active') {
      return res.status(401).json({ error: 'User account is not active' });
    }
    if (dbUser.organisation.status !== 'active') {
      return res.status(403).json({ error: 'Organisation is not active' });
    }

    req.user = {
      ...tokenUser,
      organisationId: dbUser.organisationId,
      role: dbUser.role
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function authenticateStrict(req: Request, res: Response, next: NextFunction) {
  return authenticate(req, res, next);
}

export function requirePermission(...codes: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    try {
      // role is refreshed from DB in authenticate
      if (req.user.role === 'system_admin') return next();
      const ok = await permissionService.userHasAnyPermission(req.user.id, codes);
      if (!ok) {
        return res.status(403).json({
          error: 'Insufficient permissions',
          required: codes
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function requireSystemAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  // Relies on authenticate refreshing role from DB
  if (req.user.role !== 'system_admin') {
    return res.status(403).json({ error: 'System admin access required' });
  }
  return next();
}
