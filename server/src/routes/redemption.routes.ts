import { Router } from 'express';
import * as redemptionController from '../controllers/redemption.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('redemptions.view'), redemptionController.list);
router.get('/:id', requirePermission('redemptions.view'), redemptionController.get);
router.post('/', requirePermission('redemptions.create'), redemptionController.create);
router.patch('/:id', requirePermission('redemptions.edit'), redemptionController.update);
router.post('/:id/submit', requirePermission('redemptions.edit'), redemptionController.submit);
router.post('/:id/approve', requirePermission('redemptions.approve'), redemptionController.approve);
router.post('/:id/reject', requirePermission('redemptions.reject'), redemptionController.reject);
router.post('/:id/post', requirePermission('redemptions.post'), redemptionController.post);

export default router;
