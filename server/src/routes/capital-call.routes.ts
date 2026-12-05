import { Router } from 'express';
import * as capitalCallController from '../controllers/capital-call.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('capital_calls.view'), capitalCallController.list);
router.get('/:id', requirePermission('capital_calls.view'), capitalCallController.get);
router.post('/', requirePermission('capital_calls.create'), capitalCallController.create);
router.post('/:id/submit', requirePermission('capital_calls.edit'), capitalCallController.submit);
router.post(
  '/:id/approve',
  requirePermission('capital_calls.approve'),
  capitalCallController.approve
);
router.post(
  '/:id/reject',
  requirePermission('capital_calls.reject'),
  capitalCallController.reject
);
router.post(
  '/:id/allocations/:allocId/pay',
  requirePermission('contributions.create'),
  capitalCallController.payAllocation
);

export default router;
