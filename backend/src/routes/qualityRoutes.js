import { Router } from 'express';
import {
  createQualityCheck,
  getQualityChecks,
  updateReworkStatus,
} from '../controllers/qualityController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.route('/').get(getQualityChecks).post(createQualityCheck);
router.patch('/:id/rework', updateReworkStatus);

export default router;
