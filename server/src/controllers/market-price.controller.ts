import type { Request, Response, NextFunction } from 'express';
import * as marketPriceService from '../services/market-price.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await marketPriceService.listMarketPrices(req.user!, {
        asset_id: typeof req.query.asset_id === 'string' ? req.query.asset_id : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await marketPriceService.upsertMarketPrice(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await marketPriceService.updateMarketPrice(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}
