import {
  askGeminiErpAssistant,
  getArtisanRecommendationsFromAi,
  getDailyBriefingFromAi,
  getDemandForecastFromAi,
  getInventoryForecastFromAi,
} from '../services/aiService.js';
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
    const language = req.body?.language === 'ta' ? 'ta' : 'en';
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
