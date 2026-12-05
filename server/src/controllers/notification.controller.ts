import type { Request, Response, NextFunction } from 'express';
import * as notificationService from '../services/notification.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await notificationService.listMine(req.user!, {
        unread_only: req.query.unread_only === '1' || req.query.unread_only === 'true',
        limit: req.query.limit ? Number(req.query.limit) : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await notificationService.markRead(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function pendingCounts(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await notificationService.pendingCounts(req.user!));
  } catch (err) {
    return next(err);
  }
}
