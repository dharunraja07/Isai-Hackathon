import { Router } from 'express';
import {
  chatWithAssistant,
  getArtisanRecommendations,
  getDailyBriefing,
  getDemandForecast,
  getInventoryForecast,
} from '../controllers/aiController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/daily-briefing', authorizeRoles('Admin', 'Manager', 'Artisan'), getDailyBriefing);
router.post('/chat', authorizeRoles('Admin', 'Manager', 'Artisan'), chatWithAssistant);
router.get('/inventory-forecast', authorizeRoles('Admin', 'Manager'), getInventoryForecast);
router.get('/demand-forecast', authorizeRoles('Admin', 'Manager'), getDemandForecast);
router.get(
  '/artisan-recommendations',
  authorizeRoles('Admin', 'Manager'),
  getArtisanRecommendations
);

export default router;
