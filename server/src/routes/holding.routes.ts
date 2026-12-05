import { Router } from 'express';
import * as holdingController from '../controllers/holding.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('holdings.view'), holdingController.list);
router.get('/:id', requirePermission('holdings.view'), holdingController.get);

export default router;
