import type { Request, Response, NextFunction } from 'express';
import * as investorService from '../services/investor.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await investorService.listInvestors(req.user!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        kycStatus: typeof req.query.kyc_status === 'string' ? req.query.kyc_status : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await investorService.getInvestor(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await investorService.createInvestor(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await investorService.updateInvestor(req.user!, req.params.id, req.body || {}));
  } catch (err) {
    return next(err);
  }
}

export async function listAllUnitHolders(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await investorService.listAllUnitHolders(req.user!, {
        fund_id: typeof req.query.fund_id === 'string' ? req.query.fund_id : undefined,
        investor_id: typeof req.query.investor_id === 'string' ? req.query.investor_id : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function listUnitHolders(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await investorService.listUnitHolders(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function createUnitHolder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await investorService.createUnitHolder(req.user!, req.params.id, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function updateUnitHolder(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await investorService.updateUnitHolder(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}
