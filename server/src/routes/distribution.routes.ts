import { Router } from 'express';
import * as distributionController from '../controllers/distribution.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('distributions.view'), distributionController.list);
router.get('/:id', requirePermission('distributions.view'), distributionController.get);
router.post('/', requirePermission('distributions.create'), distributionController.create);
router.post('/:id/submit', requirePermission('distributions.edit'), distributionController.submit);
router.post(
  '/:id/approve',
  requirePermission('distributions.approve'),
  distributionController.approve
);
router.post(
  '/:id/reject',
  requirePermission('distributions.reject'),
  distributionController.reject
);
router.post(
  '/:id/allocations/:allocId/pay',
  requirePermission('distributions.edit'),
  distributionController.payAllocation
);

export default router;
