import { Router } from 'express';
import * as defaultAccountController from '../controllers/default-account.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get(
  '/defaults',
  requirePermission('accounting.view'),
  defaultAccountController.list
);
router.put(
  '/defaults',
  requirePermission('settings.edit', 'accounting.edit', 'accounting.mapping'),
  defaultAccountController.upsert
);

export default router;
