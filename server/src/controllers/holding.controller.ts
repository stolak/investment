import type { Request, Response, NextFunction } from 'express';
import * as holdingService from '../services/holding.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await holdingService.listHoldings(req.user!, {
        portfolio_id:
          typeof req.query.portfolio_id === 'string' ? req.query.portfolio_id : undefined,
        asset_id: typeof req.query.asset_id === 'string' ? req.query.asset_id : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await holdingService.getHolding(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}
