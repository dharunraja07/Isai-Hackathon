import {
  askGeminiErpAssistant,
  confirmPendingAiAction,
  getArtisanRecommendationsFromAi,
  getDailyBriefingFromAi,
  getDemandForecastFromAi,
  getInventoryForecastFromAi,
} from '../services/aiService.js';
import { synthesizeWithSarvam, transcribeWithSarvam } from '../services/voiceService.js';
import { isValidObjectId } from '../utils/apiHelpers.js';

export async function getInventoryForecast(req, res, next) {
  try {
    const forecast = await getInventoryForecastFromAi();
    return res.status(200).json({
      success: true,
      message: 'Inventory forecast generated successfully',
      data: forecast,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDemandForecast(req, res, next) {
  try {
    const months = Math.min(12, Math.max(1, Number.parseInt(req.query.months, 10) || 3));
    const forecast = await getDemandForecastFromAi(months);
    return res.status(200).json({
      success: true,
      message: 'Demand forecast generated successfully',
      data: forecast,
    });
  } catch (error) {
    next(error);
  }
}

export async function getArtisanRecommendations(req, res, next) {
  try {
    const productionId = req.query.productionId || req.body?.productionId || '';
    if (!isValidObjectId(productionId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid productionId is required.',
        data: null,
      });
    }

    const recommendations = await getArtisanRecommendationsFromAi(productionId);
    return res.status(200).json({
      success: true,
      message: 'Artisan assignment recommendations generated (awaiting manager approval)',
      data: recommendations,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDailyBriefing(req, res, next) {
  try {
    const forceRefresh = req.query?.refresh === 'true';
    const briefing = await getDailyBriefingFromAi({ user: req.user, forceRefresh });
    return res.status(200).json({
      success: true,
      message: 'Morning AI daily briefing generated',
      data: briefing,
    });
  } catch (error) {
    next(error);
  }
}

export async function chatWithAssistant(req, res, next) {
  try {
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const question = rawQuestion.slice(0, 500);
    const requestedLang = req.body?.language;
    const language = ['ta', 'en', 'mixed', 'auto'].includes(requestedLang)
      ? requestedLang
      : 'auto';
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    if (!question) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a question for the ERP assistant.',
        data: null,
      });
    }

    const result = await askGeminiErpAssistant({ question, user: req.user, language, history });
    return res.status(200).json({
      success: true,
      message: 'AI assistant response generated',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function confirmAiAction(req, res, next) {
  try {
    const actionId = typeof req.body?.actionId === 'string' ? req.body.actionId.trim() : '';
    if (!actionId) {
      return res.status(400).json({
        success: false,
        message: 'Confirmation actionId is required.',
        data: null,
      });
    }

    const result = await confirmPendingAiAction({ actionId, user: req.user });
    return res.status(200).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function speechToText(req, res, next) {
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({
        success: false,
        message: 'Please record and upload an audio clip.',
        data: null,
      });
    }

    const languageCode =
      typeof req.body?.languageCode === 'string' && req.body.languageCode.trim()
        ? req.body.languageCode.trim()
        : 'unknown';

    const result = await transcribeWithSarvam({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      languageCode,
    });

    return res.status(200).json({
      success: true,
      message: 'Speech transcribed successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function textToSpeech(req, res, next) {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const language = ['ta', 'en', 'mixed'].includes(req.body?.language)
      ? req.body.language
      : 'en';

    if (!text) {
      return res.status(400).json({
        success: false,
        message: 'Text is required for speech synthesis.',
        data: null,
      });
    }

    const result = await synthesizeWithSarvam({ text, language });
    return res.status(200).json({
      success: true,
      message: 'Speech synthesized successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
