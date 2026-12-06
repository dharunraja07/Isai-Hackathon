import { Router } from 'express';
import {
  createArtisan,
  getArtisanById,
  getArtisans,
  updateArtisan,
} from '../controllers/artisanController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.route('/').get(getArtisans).post(createArtisan);
router.route('/:id').get(getArtisanById).put(updateArtisan);

export default router;
