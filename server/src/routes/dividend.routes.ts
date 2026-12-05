import { Router } from 'express';
import * as dividendController from '../controllers/dividend.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('dividends.view'), dividendController.list);
router.get('/:id', requirePermission('dividends.view'), dividendController.get);
router.post('/', requirePermission('dividends.create'), dividendController.create);
router.post('/:id/submit', requirePermission('dividends.edit'), dividendController.submit);
router.post('/:id/approve', requirePermission('dividends.approve'), dividendController.approve);
router.post('/:id/reject', requirePermission('dividends.reject'), dividendController.reject);
router.post(
  '/:id/entitlements/:entitlementId/pay',
  requirePermission('dividends.edit'),
  dividendController.payEntitlement
);

export default router;
