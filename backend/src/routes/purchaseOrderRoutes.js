import { Router } from 'express';
import {
  createPurchaseOrder,
  getPurchaseOrderById,
  getPurchaseOrders,
  receivePurchaseOrder,
  updatePurchaseOrderStatus,
} from '../controllers/purchaseOrderController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.route('/').get(getPurchaseOrders).post(createPurchaseOrder);
router.get('/:id', getPurchaseOrderById);
router.patch('/:id/status', updatePurchaseOrderStatus);
router.patch('/:id/receive', receivePurchaseOrder);

export default router;
