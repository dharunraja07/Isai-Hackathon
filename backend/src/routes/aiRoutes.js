import { Router } from 'express';
import multer from 'multer';
import {
  chatWithAssistant,
  confirmAiAction,
  getArtisanRecommendations,
  getDailyBriefing,
  getDemandForecast,
  getInventoryForecast,
  speechToText,
  textToSpeech,
} from '../controllers/aiController.js';
import {
  aiHourLimiter,
  aiMinuteLimiter,
  voiceHourLimiter,
  voiceMinuteLimiter,
} from '../middleware/aiRateLimiter.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();
const ALLOWED_AUDIO_PREFIXES = ['audio/', 'video/webm', 'application/octet-stream'];

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ok = ALLOWED_AUDIO_PREFIXES.some((prefix) => mime.startsWith(prefix));
    if (!ok) {
      const err = new Error('Unsupported audio format. Please record audio using your microphone.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

// Authenticate first so all AI and voice rate limits are strictly enforced per user.
router.use(protect);

router.post(
  '/speech-to-text',
  authorizeRoles('Admin', 'Manager', 'Artisan'),
  voiceMinuteLimiter,
  voiceHourLimiter,
  audioUpload.single('audio'),
  speechToText
);
router.post(
  '/text-to-speech',
  authorizeRoles('Admin', 'Manager', 'Artisan'),
  voiceMinuteLimiter,
  voiceHourLimiter,
  textToSpeech
);

router.get(
  '/daily-briefing',
  aiMinuteLimiter,
  aiHourLimiter,
  authorizeRoles('Admin', 'Manager', 'Artisan'),
  getDailyBriefing
);
router.post(
  '/chat',
  aiMinuteLimiter,
  aiHourLimiter,
  authorizeRoles('Admin', 'Manager', 'Artisan'),
  chatWithAssistant
);
router.post(
  '/confirm-action',
  aiMinuteLimiter,
  aiHourLimiter,
  authorizeRoles('Admin', 'Manager'),
  confirmAiAction
);
router.get(
  '/inventory-forecast',
  aiMinuteLimiter,
  aiHourLimiter,
  authorizeRoles('Admin', 'Manager'),
  getInventoryForecast
);
router.get(
  '/demand-forecast',
  aiMinuteLimiter,
  aiHourLimiter,
  authorizeRoles('Admin', 'Manager'),
  getDemandForecast
);
router.get(
  '/artisan-recommendations',
  aiMinuteLimiter,
  aiHourLimiter,
  authorizeRoles('Admin', 'Manager'),
  getArtisanRecommendations
);

export default router;
