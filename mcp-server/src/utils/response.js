import { formatSafeError } from './errors.js';
import { SERVER_PAGINATION } from '../config/server.config.js';

const STRIP_FIELDS = new Set([
  'password',
  '__v',
  'salt',
  'refreshToken',
  'refresh_token',
  'bankDetails',
  'bankAccount',
  'accountNumber',
  'ifsc',
  'ifscCode',
  'upiId',
]);

export function sanitizeData(value, depth = 0) {
  if (depth > 10 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeData(item, depth + 1));
  }

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (STRIP_FIELDS.has(key)) continue;
    out[key] = sanitizeData(val, depth + 1);
  }
  return out;
}

export function normalizePagination({ page, limit } = {}) {
  const safePage = Number.isFinite(Number(page)) && Number(page) >= 1 ? Math.floor(Number(page)) : 1;
  const rawLimit = Number.isFinite(Number(limit)) && Number(limit) >= 1
    ? Math.floor(Number(limit))
    : SERVER_PAGINATION.defaultLimit;
  const safeLimit = Math.min(rawLimit, SERVER_PAGINATION.maxLimit);
  return { page: safePage, limit: safeLimit };
}

export function successToolResult(summary, data = {}) {
  const cleanData = sanitizeData(data);
  const structuredContent = {
    success: true,
    summary,
    ...cleanData,
  };
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(structuredContent, null, 2),
      },
    ],
    structuredContent,
  };
}

export function errorToolResult(err) {
  const safe = formatSafeError(err);
  const structuredContent = {
    success: false,
    error: safe,
  };
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify(structuredContent, null, 2),
      },
    ],
    structuredContent,
  };
}
