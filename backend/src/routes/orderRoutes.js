import { Router } from 'express';
import {
  createOrder,
  getOrderById,
  getOrders,
  updateOrder,
  updateOrderStatus,
} from '../controllers/orderController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.route('/').get(getOrders).post(createOrder);
router.route('/:id').get(getOrderById).put(updateOrder);
router.patch('/:id/status', updateOrderStatus);

export default router;
