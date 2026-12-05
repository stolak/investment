import { Router } from 'express';
import * as investorController from '../controllers/investor.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('investors.view'), investorController.list);
router.post('/', requirePermission('investors.create'), investorController.create);

router.get(
  '/unit-holders',
  requirePermission('investors.view'),
  investorController.listAllUnitHolders
);
router.patch(
  '/unit-holders/:id',
  requirePermission('investors.edit'),
  investorController.updateUnitHolder
);

router.get(
  '/:id/unit-holders',
  requirePermission('investors.view'),
  investorController.listUnitHolders
);
router.post(
  '/:id/unit-holders',
  requirePermission('investors.create'),
  investorController.createUnitHolder
);

router.get('/:id', requirePermission('investors.view'), investorController.get);
router.patch('/:id', requirePermission('investors.edit'), investorController.update);

export default router;
