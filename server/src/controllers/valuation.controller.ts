import type { Request, Response, NextFunction } from 'express';
import * as valuationService from '../services/valuation.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await valuationService.listValuations(req.user!, {
        portfolio_id:
          typeof req.query.portfolio_id === 'string' ? req.query.portfolio_id : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        fund_id: typeof req.query.fund_id === 'string' ? req.query.fund_id : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await valuationService.getValuation(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await valuationService.createAndRunValuation(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}
