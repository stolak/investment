import type { Request, Response, NextFunction } from 'express';
import * as unitPriceService from '../services/unit-price.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await unitPriceService.listUnitPrices(req.user!, {
        fund_id: typeof req.query.fund_id === 'string' ? req.query.fund_id : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function getFundUnitPrice(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await unitPriceService.getFundUnitPrice(
        req.user!,
        req.params.id,
        typeof req.query.date === 'string' ? req.query.date : undefined
      )
    );
  } catch (err) {
    return next(err);
  }
}
