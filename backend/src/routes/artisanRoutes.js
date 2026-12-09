import { Router } from 'express';
import {
  createArtisan,
  deleteArtisan,
  getArtisanById,
  getArtisans,
  getMyArtisanProfile,
  updateArtisan,
} from '../controllers/artisanController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/me', protect, authorizeRoles('Artisan', 'Admin', 'Manager'), getMyArtisanProfile);

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.route('/').get(getArtisans).post(createArtisan);
router.route('/:id').get(getArtisanById).put(updateArtisan).delete(deleteArtisan);

export default router;
