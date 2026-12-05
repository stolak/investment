import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import rbacRoutes from './rbac.routes.js';
import auditRoutes from './audit.routes.js';
import investorRoutes from './investor.routes.js';
import fundRoutes from './fund.routes.js';
import assetRoutes from './asset.routes.js';
import portfolioRoutes from './portfolio.routes.js';
import holdingRoutes from './holding.routes.js';
import transactionRoutes from './transaction.routes.js';
import journalRoutes from './journal.routes.js';
import accountingRoutes from './accounting.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/rbac', rbacRoutes);
router.use('/audit', auditRoutes);
router.use('/investors', investorRoutes);
router.use('/funds', fundRoutes);
router.use('/assets', assetRoutes);
router.use('/portfolios', portfolioRoutes);
router.use('/holdings', holdingRoutes);
router.use('/transactions', transactionRoutes);
router.use('/journals', journalRoutes);
router.use('/accounting', accountingRoutes);

export default router;
