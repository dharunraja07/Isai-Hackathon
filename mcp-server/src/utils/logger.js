const LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const REDACTED_KEYS = new Set([
  'password',
  'token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'authorization',
  'x-mcp-assertion',
  'mcp_internal_assertion_secret',
  'secret',
  'apikey',
  'api_key',
  'bankdetails',
  'bankaccount',
  'accountnumber',
  'ifsc',
  'ifsccode',
  'jwt_secret',
  'mongo_uri',
]);

export function redactSensitive(value, depth = 0) {
  if (depth > 8) return '[MaxDepth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('Bearer ')) return 'Bearer [REDACTED]';
    return value;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = redactSensitive(val, depth + 1);
    }
  }
  return out;
}

export function createLogger(level = 'info') {
  const threshold = LEVELS[level] ?? LEVELS.info;

  function emit(lvl, message, meta = {}) {
    if ((LEVELS[lvl] ?? LEVELS.info) > threshold) return;
    const entry = {
      ts: new Date().toISOString(),
      level: lvl,
      msg: message,
      ...redactSensitive(meta),
    };
    process.stderr.write(`${JSON.stringify(entry)}\n`);
  }

  return {
    error: (msg, meta) => emit('error', msg, meta),
    warn: (msg, meta) => emit('warn', msg, meta),
    info: (msg, meta) => emit('info', msg, meta),
    debug: (msg, meta) => emit('debug', msg, meta),
  };
}

export const logger = createLogger(process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'error' : 'info'));
