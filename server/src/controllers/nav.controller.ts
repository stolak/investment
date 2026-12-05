import type { Request, Response, NextFunction } from 'express';
import * as navService from '../services/nav.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await navService.listNavRecords(req.user!, {
        fund_id: typeof req.query.fund_id === 'string' ? req.query.fund_id : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await navService.getNavRecord(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await navService.createNavRecord(req.user!, req.body || {});
    return res.status(201).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await navService.updateNavRecord(req.user!, req.params.id, req.body || {}));
  } catch (err) {
    return next(err);
  }
}

export async function submit(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await navService.submitNav(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await navService.approveNav(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await navService.rejectNav(req.user!, req.params.id, req.body || {}));
  } catch (err) {
    return next(err);
  }
}

export async function publish(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await navService.publishNav(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}
