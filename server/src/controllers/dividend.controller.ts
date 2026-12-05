import type { Request, Response, NextFunction } from 'express';
import * as dividendService from '../services/dividend.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await dividendService.listDividends(req.user!, {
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
    return res.json(await dividendService.getDividend(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await dividendService.createDividend(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function submit(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await dividendService.submitDividend(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await dividendService.approveDividend(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await dividendService.rejectDividend(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}

export async function payEntitlement(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await dividendService.payDividendEntitlement(
        req.user!,
        req.params.id,
        req.params.entitlementId,
        req.body || {}
      )
    );
  } catch (err) {
    return next(err);
  }
}
