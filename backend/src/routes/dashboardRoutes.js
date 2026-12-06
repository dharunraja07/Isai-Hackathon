import { Router } from 'express';
import {
  getDashboardOverview,
  getProductionAnalytics,
  getSalesAnalytics,
} from '../controllers/dashboardController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/overview', authorizeRoles('Admin', 'Manager', 'Artisan'), getDashboardOverview);
router.get('/sales', authorizeRoles('Admin', 'Manager'), getSalesAnalytics);
router.get('/production', authorizeRoles('Admin', 'Manager'), getProductionAnalytics);

export default router;
