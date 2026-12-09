export function createRateLimiter({ windowMs = 60000, maxRequests = 120 } = {}) {
  const buckets = new Map();

  function pruneExpired(now) {
    if (buckets.size < 500) return;
    for (const [key, entry] of buckets.entries()) {
      if (now > entry.resetAt) {
        buckets.delete(key);
      }
    }
  }

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    pruneExpired(now);

    const actorKey =
      req.auth?.extra?.identity?.userId ||
      req.auth?.clientId ||
      req.ip ||
      'anonymous';
    const key = `${actorKey}:${req.baseUrl || ''}:${req.path}`;
    const existing = buckets.get(key);

    if (!existing || now > existing.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: 'too_many_requests',
        message: 'Rate limit exceeded for MCP endpoint. Please retry later.',
      });
    }

    existing.count += 1;
    return next();
  };
}
