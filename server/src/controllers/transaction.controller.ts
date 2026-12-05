import type { Request, Response, NextFunction } from 'express';
import * as transactionService from '../services/transaction.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await transactionService.listTransactions(req.user!, {
        portfolio_id:
          typeof req.query.portfolio_id === 'string' ? req.query.portfolio_id : undefined,
        asset_id: typeof req.query.asset_id === 'string' ? req.query.asset_id : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        txn_type: typeof req.query.txn_type === 'string' ? req.query.txn_type : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await transactionService.getTransaction(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transactionService.createTransaction(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await transactionService.updateTransaction(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}

export async function submit(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await transactionService.submitTransaction(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await transactionService.approveTransaction(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await transactionService.rejectTransaction(req.user!, req.params.id, req.body || {})
    );
  } catch (err) {
    return next(err);
  }
}

export async function post(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await transactionService.postTransaction(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}
