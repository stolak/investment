import { Router } from 'express';
import * as transactionController from '../controllers/transaction.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('transactions.view'), transactionController.list);
router.get('/:id', requirePermission('transactions.view'), transactionController.get);
router.post('/', requirePermission('transactions.create'), transactionController.create);
router.patch('/:id', requirePermission('transactions.edit'), transactionController.update);
router.post('/:id/submit', requirePermission('transactions.edit'), transactionController.submit);
router.post(
  '/:id/approve',
  requirePermission('transactions.approve'),
  transactionController.approve
);
router.post(
  '/:id/reject',
  requirePermission('transactions.reject'),
  transactionController.reject
);
router.post('/:id/post', requirePermission('transactions.post'), transactionController.post);

export default router;
