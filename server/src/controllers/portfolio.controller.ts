import type { Request, Response, NextFunction } from 'express';
import * as portfolioService from '../services/portfolio.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await portfolioService.listPortfolios(req.user!, {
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
    return res.json(await portfolioService.getPortfolio(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await portfolioService.createPortfolio(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await portfolioService.updatePortfolio(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}
