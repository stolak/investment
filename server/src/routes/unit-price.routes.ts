import { Router } from 'express';
import * as unitPriceController from '../controllers/unit-price.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('unit_pricing.view'), unitPriceController.list);

export default router;
