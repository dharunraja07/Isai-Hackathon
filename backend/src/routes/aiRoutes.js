import { Router } from 'express';
import {
  chatWithAssistant,
  getArtisanRecommendations,
  getDemandForecast,
  getInventoryForecast,
} from '../controllers/aiController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.post('/chat', authorizeRoles('Admin', 'Manager', 'Artisan'), chatWithAssistant);
router.get('/inventory-forecast', authorizeRoles('Admin', 'Manager'), getInventoryForecast);
router.get('/demand-forecast', authorizeRoles('Admin', 'Manager'), getDemandForecast);
router.get(
  '/artisan-recommendations',
  authorizeRoles('Admin', 'Manager'),
  getArtisanRecommendations
);

export default router;
