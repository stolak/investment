import { Router } from 'express';
import * as subscriptionController from '../controllers/subscription.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('subscriptions.view'), subscriptionController.list);
router.get('/:id', requirePermission('subscriptions.view'), subscriptionController.get);
router.post('/', requirePermission('subscriptions.create'), subscriptionController.create);
router.patch('/:id', requirePermission('subscriptions.edit'), subscriptionController.update);
router.post('/:id/submit', requirePermission('subscriptions.edit'), subscriptionController.submit);
router.post(
  '/:id/approve',
  requirePermission('subscriptions.approve'),
  subscriptionController.approve
);
router.post(
  '/:id/reject',
  requirePermission('subscriptions.reject'),
  subscriptionController.reject
);
router.post('/:id/post', requirePermission('subscriptions.post'), subscriptionController.post);

export default router;
