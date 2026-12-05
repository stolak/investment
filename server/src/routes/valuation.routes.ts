import { Router } from 'express';
import * as valuationController from '../controllers/valuation.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('valuations.view'), valuationController.list);
router.get('/:id', requirePermission('valuations.view'), valuationController.get);
router.post('/', requirePermission('valuations.create'), valuationController.create);

export default router;
