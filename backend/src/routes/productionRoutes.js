import { Router } from 'express';
import {
  createProduction,
  getProductionById,
  getProductions,
  updateProductionStatus,
} from '../controllers/productionController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.route('/').get(getProductions).post(createProduction);
router.get('/:id', getProductionById);
router.patch('/:id/status', updateProductionStatus);

export default router;
