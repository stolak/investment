import { Router } from 'express';
import * as assetController from '../controllers/asset.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/categories', requirePermission('assets.view'), assetController.listCategories);
router.post('/categories', requirePermission('assets.create'), assetController.createCategory);

router.get('/', requirePermission('assets.view'), assetController.list);
router.get('/:id', requirePermission('assets.view'), assetController.get);
router.post('/', requirePermission('assets.create'), assetController.create);
router.patch('/:id', requirePermission('assets.edit'), assetController.update);

export default router;
