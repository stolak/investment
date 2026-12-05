import type { Request, Response, NextFunction } from 'express';
import * as assetService from '../services/asset.service.js';

export async function listCategories(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await assetService.listCategories(req.user!));
  } catch (err) {
    return next(err);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assetService.createCategory(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await assetService.listAssets(req.user!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await assetService.getAsset(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assetService.createAsset(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await assetService.updateAsset(req.user!, req.params.id, req.body || {}));
  } catch (err) {
    return next(err);
  }
}
