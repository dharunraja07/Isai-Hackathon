import { formatSafeError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function errorHandler(err, req, res, _next) {
  const safe = formatSafeError(err);

  logger.error('Express error handler triggered', {
    correlationId: req?.correlationId || null,
    code: safe.code,
    statusCode: safe.statusCode,
    message: err?.message,
  });

  if (res.headersSent) {
    return;
  }

  res.status(safe.statusCode).json({
    success: false,
    error: safe,
  });
}
