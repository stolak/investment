import { Router } from 'express';
import * as portfolioController from '../controllers/portfolio.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('portfolios.view'), portfolioController.list);
router.get('/:id', requirePermission('portfolios.view'), portfolioController.get);
router.post('/', requirePermission('portfolios.create'), portfolioController.create);
router.patch('/:id', requirePermission('portfolios.edit'), portfolioController.update);

export default router;
