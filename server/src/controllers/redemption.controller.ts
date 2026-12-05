import type { Request, Response, NextFunction } from 'express';
import * as redemptionService from '../services/redemption.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await redemptionService.listRedemptions(req.user!, {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        unit_holder_id:
          typeof req.query.unit_holder_id === 'string' ? req.query.unit_holder_id : undefined,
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
    return res.json(await redemptionService.getRedemption(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await redemptionService.createRedemption(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await redemptionService.updateRedemption(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}

export async function submit(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await redemptionService.submitRedemption(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await redemptionService.approveRedemption(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await redemptionService.rejectRedemption(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}

export async function post(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await redemptionService.postRedemption(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}
