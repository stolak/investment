import { Router } from 'express';
import * as marketPriceController from '../controllers/market-price.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('valuations.view'), marketPriceController.list);
router.post('/', requirePermission('valuations.create'), marketPriceController.create);
router.patch('/:id', requirePermission('valuations.edit'), marketPriceController.update);

export default router;
