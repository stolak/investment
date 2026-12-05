import { Router } from 'express';
import * as navController from '../controllers/nav.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('nav.view'), navController.list);
router.get('/:id', requirePermission('nav.view'), navController.get);
router.post('/', requirePermission('nav.create', 'nav.calculate'), navController.create);
router.patch('/:id', requirePermission('nav.edit', 'nav.calculate'), navController.update);
router.post('/:id/submit', requirePermission('nav.edit', 'nav.calculate'), navController.submit);
router.post('/:id/approve', requirePermission('nav.approve'), navController.approve);
router.post('/:id/reject', requirePermission('nav.reject', 'nav.approve'), navController.reject);
router.post('/:id/publish', requirePermission('nav.approve', 'nav.post'), navController.publish);

export default router;
