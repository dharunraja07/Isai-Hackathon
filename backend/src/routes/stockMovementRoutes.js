import { Router } from 'express';
import { getStockMovements } from '../controllers/stockMovementController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.get('/', getStockMovements);

export default router;
