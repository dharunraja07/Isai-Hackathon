import { Router } from 'express';
import {
  chatWithAssistant,
  getArtisanRecommendations,
  getDailyBriefing,
  getDemandForecast,
  getInventoryForecast,
} from '../controllers/aiController.js';
import { aiHourLimiter, aiMinuteLimiter } from '../middleware/aiRateLimiter.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

// Authenticate first so AI rate limits are strictly enforced per user.
router.use(protect, aiMinuteLimiter, aiHourLimiter);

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
