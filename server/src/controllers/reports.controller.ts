import type { Request, Response, NextFunction } from 'express';
import * as reportsService from '../services/reports.service.js';

function q(req: Request, key: string): string | undefined {
  const v = req.query[key];
  return typeof v === 'string' ? v : undefined;
}

export async function portfolioHoldings(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await reportsService.portfolioHoldings(req.user!, q(req, 'portfolio_id')));
  } catch (err) {
    return next(err);
  }
}

export async function fundSummary(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await reportsService.fundSummary(req.user!, q(req, 'fund_id')));
  } catch (err) {
    return next(err);
  }
}

export async function investorStatement(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await reportsService.investorStatement(req.user!, {
        investor_id: q(req, 'investor_id'),
        from: q(req, 'from'),
        to: q(req, 'to')
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function auditReport(req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(
      await reportsService.auditReport(req.user!, {
        from: q(req, 'from'),
        to: q(req, 'to'),
        module: q(req, 'module')
      })
    );
  } catch (err) {
    return next(err);
  }
}

export async function exportCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await reportsService.exportCsv(req.user!, q(req, 'type'), {
      portfolio_id: q(req, 'portfolio_id'),
      fund_id: q(req, 'fund_id'),
      investor_id: q(req, 'investor_id'),
      from: q(req, 'from'),
      to: q(req, 'to'),
      module: q(req, 'module')
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    return res.send(result.body);
  } catch (err) {
    return next(err);
  }
}
