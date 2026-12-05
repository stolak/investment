import { Router } from 'express';
import * as journalController from '../controllers/journal.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('accounting.view'), journalController.list);
router.get('/:id', requirePermission('accounting.view'), journalController.get);
router.post(
  '/:id/reverse',
  requirePermission('accounting.reverse'),
  journalController.reverse
);

export default router;
