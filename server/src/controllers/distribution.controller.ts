import type { Request, Response, NextFunction } from 'express';
import * as distributionService from '../services/distribution.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await distributionService.listDistributions(req.user!, {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        fund_id: typeof req.query.fund_id === 'string' ? req.query.fund_id : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await distributionService.getDistribution(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await distributionService.createDistribution(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function submit(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await distributionService.submitDistribution(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await distributionService.approveDistribution(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await distributionService.rejectDistribution(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}

export async function payAllocation(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await distributionService.payDistributionAllocation(
        req.user!,
        req.params.id,
        req.params.allocId,
        req.body || {}
      )
    );
  } catch (err) {
    return next(err);
  }
}
