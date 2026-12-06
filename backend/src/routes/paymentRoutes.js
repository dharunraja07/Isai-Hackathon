import { Router } from 'express';
import {
  createPayment,
  getPayments,
  previewWageCalculation,
  updatePaymentStatus,
} from '../controllers/paymentController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/', authorizeRoles('Admin', 'Manager', 'Artisan'), getPayments);
router.post('/calculate', authorizeRoles('Admin', 'Manager'), previewWageCalculation);
router.post('/', authorizeRoles('Admin'), createPayment);
router.patch('/:id/status', authorizeRoles('Admin'), updatePaymentStatus);

export default router;
