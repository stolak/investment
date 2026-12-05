import { Router } from 'express';
import * as integrationController from '../controllers/integration.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get(
  '/connection',
  requirePermission('integrations.view'),
  integrationController.getConnection
);
router.put(
  '/connection',
  requirePermission('integrations.edit'),
  integrationController.upsertConnection
);
router.post(
  '/connection/test',
  requirePermission('integrations.edit', 'integrations.sync'),
  integrationController.testConnection
);

router.get(
  '/remote-accounts',
  requirePermission('integrations.view'),
  integrationController.listRemoteAccounts
);

router.get(
  '/mappings',
  requirePermission('integrations.view'),
  integrationController.listMappings
);
router.put(
  '/mappings',
  requirePermission('integrations.edit'),
  integrationController.upsertMapping
);

router.get(
  '/sync-records',
  requirePermission('integrations.view'),
  integrationController.listSyncRecords
);
router.post(
  '/sync-records/:id/retry',
  requirePermission('integrations.sync'),
  integrationController.retrySync
);
router.post(
  '/sync-pending',
  requirePermission('integrations.sync'),
  integrationController.syncPending
);

export default router;
