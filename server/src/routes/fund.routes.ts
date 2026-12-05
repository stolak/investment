import { Router } from 'express';
import * as fundController from '../controllers/fund.controller.js';
import * as unitPriceController from '../controllers/unit-price.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('funds.view'), fundController.list);
router.get(
  '/:id/unit-price',
  requirePermission('unit_pricing.view', 'funds.view'),
  unitPriceController.getFundUnitPrice
);
router.get('/:id', requirePermission('funds.view'), fundController.get);
router.post('/', requirePermission('funds.create'), fundController.create);
router.patch('/:id', requirePermission('funds.edit'), fundController.update);

export default router;
