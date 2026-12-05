import { Router } from 'express';
import * as reportsController from '../controllers/reports.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get(
  '/portfolio-holdings',
  requirePermission('reports.view'),
  reportsController.portfolioHoldings
);
router.get('/fund-summary', requirePermission('reports.view'), reportsController.fundSummary);
router.get(
  '/investor-statement',
  requirePermission('reports.view'),
  reportsController.investorStatement
);
router.get('/audit', requirePermission('reports.view', 'audit.view'), reportsController.auditReport);
router.get('/export.csv', requirePermission('reports.export'), reportsController.exportCsv);

export default router;
