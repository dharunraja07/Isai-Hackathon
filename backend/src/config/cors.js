const BASE_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://isai-hackathon.vercel.app',
];

const LOCAL_NETWORK_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|[a-z0-9-]+\.local)(:\d+)?$/i;

const VERCEL_PREVIEW_REGEX =
  /^https:\/\/[a-z0-9-]*isai-hackathon[a-z0-9-]*\.vercel\.app$/i;

function getConfiguredOrigins() {
  const raw = [process.env.CLIENT_URL, process.env.CORS_ORIGINS]
    .filter(Boolean)
    .join(',');
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function isAllowedOrigin(origin) {
  if (!origin) return true;

  const normalized = origin.replace(/\/+$/, '');
  const configured = getConfiguredOrigins();

  if (
    BASE_ALLOWED_ORIGINS.includes(normalized) ||
    configured.includes(normalized) ||
    VERCEL_PREVIEW_REGEX.test(normalized)
  ) {
    return true;
  }

  if (process.env.NODE_ENV !== 'production' && LOCAL_NETWORK_ORIGIN_REGEX.test(normalized)) {
    return true;
  }

  return false;
}
