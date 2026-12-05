import type { Request, Response, NextFunction } from 'express';
import * as defaultAccountService from '../services/default-account.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await defaultAccountService.listDefaults(req.user!));
  } catch (err) {
    return next(err);
  }
}

export async function upsert(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await defaultAccountService.upsertDefault(req.user!, req.body || {}));
  } catch (err) {
    return next(err);
  }
}
