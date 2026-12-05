import type { Request, Response, NextFunction } from 'express';
import * as journalService from '../services/journal.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await journalService.listJournals(req.user!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        source_type: typeof req.query.source_type === 'string' ? req.query.source_type : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await journalService.getJournal(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function reverse(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await journalService.reverseJournal(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}
