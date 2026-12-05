import type { Request, Response, NextFunction } from 'express';
import * as integrationService from '../services/integration.service.js';
import * as syncService from '../services/sync.service.js';

export async function getConnection(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await integrationService.getConnection(req.user!));
  } catch (err) {
    return next(err);
  }
}

export async function upsertConnection(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await integrationService.upsertConnection(req.user!, req.body || {}));
  } catch (err) {
    return next(err);
  }
}

export async function testConnection(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await integrationService.testConnection(req.user!));
  } catch (err) {
    return next(err);
  }
}

export async function listRemoteAccounts(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await integrationService.listRemoteAccounts(req.user!));
  } catch (err) {
    return next(err);
  }
}

export async function listMappings(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await integrationService.listMappings(req.user!));
  } catch (err) {
    return next(err);
  }
}

export async function upsertMapping(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await integrationService.upsertMapping(req.user!, req.body || {}));
  } catch (err) {
    return next(err);
  }
}

export async function listSyncRecords(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await syncService.listSyncRecords(req.user!, {
        status: req.query.status ? String(req.query.status) : undefined,
        source_type: req.query.source_type ? String(req.query.source_type) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function retrySync(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await syncService.retrySync(req.user!, req.params.id));
  } catch (err) {
    return next(err);
  }
}

export async function syncPending(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = req.body?.limit ?? req.query.limit;
    return res.json(await syncService.syncPending(req.user!, limit ? Number(limit) : 20));
  } catch (err) {
    return next(err);
  }
}
