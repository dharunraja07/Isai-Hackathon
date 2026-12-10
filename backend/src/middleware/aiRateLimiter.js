import mongoose from 'mongoose';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import RateLimitBucket from '../models/RateLimitBucket.js';

/**
 * Shared MongoDB-backed fixed-window store for express-rate-limit so rate
 * limits remain consistent across multiple backend instances in production.
 * Falls back to an in-memory map if MongoDB is disconnected.
 */
export class MongoRateLimitStore {
  constructor(prefix = 'ai') {
    this.prefix = prefix;
    this.windowMs = 60 * 1000;
    this.memoryBuckets = new Map();
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  #computeWindow(now = Date.now()) {
    const windowStart = Math.floor(now / this.windowMs) * this.windowMs;
    return {
      windowStart,
      resetTime: new Date(windowStart + this.windowMs),
    };
  }

  #incrementMemory(bucketKey, resetTime) {
    const now = Date.now();
    for (const [k, entry] of this.memoryBuckets.entries()) {
      if (entry.resetTime.getTime() <= now) {
        this.memoryBuckets.delete(k);
      }
    }
    const existing = this.memoryBuckets.get(bucketKey);
    if (!existing || existing.resetTime.getTime() <= now) {
      const fresh = { totalHits: 1, resetTime };
      this.memoryBuckets.set(bucketKey, fresh);
      return fresh;
    }
    existing.totalHits += 1;
    return existing;
  }

  async increment(key) {
    const { windowStart, resetTime } = this.#computeWindow();
    const bucketKey = `${this.prefix}:${key}:${windowStart}`;

    if (mongoose.connection.readyState !== 1) {
      return this.#incrementMemory(bucketKey, resetTime);
    }

    const doc = await RateLimitBucket.findOneAndUpdate(
      { key: bucketKey },
      { $inc: { totalHits: 1 }, $setOnInsert: { resetTime } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return {
      totalHits: doc.totalHits,
      resetTime: new Date(doc.resetTime),
    };
  }

  async decrement(key) {
    const { windowStart } = this.#computeWindow();
    const bucketKey = `${this.prefix}:${key}:${windowStart}`;

    if (mongoose.connection.readyState !== 1) {
      const existing = this.memoryBuckets.get(bucketKey);
      if (existing && existing.totalHits > 0) existing.totalHits -= 1;
      return;
    }

    await RateLimitBucket.findOneAndUpdate(
      { key: bucketKey, totalHits: { $gt: 0 } },
      { $inc: { totalHits: -1 } }
    );
  }

  async resetKey(key) {
    const { windowStart } = this.#computeWindow();
    const bucketKey = `${this.prefix}:${key}:${windowStart}`;

    if (mongoose.connection.readyState !== 1) {
      this.memoryBuckets.delete(bucketKey);
      return;
    }

    await RateLimitBucket.deleteOne({ key: bucketKey });
  }
}

export function aiUserKeyGenerator(req) {
  if (req.user?._id) {
    return `user:${String(req.user._id)}`;
  }
  if (req.user?.id) {
    return `user:${String(req.user.id)}`;
  }
  return ipKeyGenerator(req.ip || '127.0.0.1');
}

function buildRateLimitHandler(windowLabel) {
  return (req, res, _next, options) => {
    const resetTime = req.rateLimit?.resetTime ? new Date(req.rateLimit.resetTime).getTime() : null;
    const retryAfterSeconds = resetTime
      ? Math.max(1, Math.ceil((resetTime - Date.now()) / 1000))
      : Math.ceil(options.windowMs / 1000);

    res.setHeader('Retry-After', String(retryAfterSeconds));

    return res.status(429).json({
      success: false,
      message: `${options.message} Please try again in ${retryAfterSeconds}s.`,
      data: {
        retryAfterSeconds,
        limit: options.limit,
        window: windowLabel,
      },
    });
  };
}

export function createAiRateLimiters({
  minuteMax = Number.parseInt(process.env.AI_RATE_LIMIT_PER_MIN || '5', 10) || 5,
  hourMax = Number.parseInt(process.env.AI_RATE_LIMIT_PER_HOUR || '30', 10) || 30,
  voiceMinuteMax = Number.parseInt(process.env.VOICE_RATE_LIMIT_PER_MIN || '10', 10) || 10,
  voiceHourMax = Number.parseInt(process.env.VOICE_RATE_LIMIT_PER_HOUR || '60', 10) || 60,
  minuteWindowMs = 60 * 1000,
  hourWindowMs = 60 * 60 * 1000,
  minuteStore = new MongoRateLimitStore('ai-min'),
  hourStore = new MongoRateLimitStore('ai-hour'),
  voiceMinuteStore = new MongoRateLimitStore('voice-min'),
  voiceHourStore = new MongoRateLimitStore('voice-hour'),
} = {}) {
  const aiMinuteLimiter = rateLimit({
    windowMs: minuteWindowMs,
    limit: minuteMax,
    keyGenerator: aiUserKeyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: true,
    store: minuteStore,
    message: `AI rate limit exceeded (${minuteMax} requests per minute per user).`,
    handler: buildRateLimitHandler('minute'),
  });

  const aiHourLimiter = rateLimit({
    windowMs: hourWindowMs,
    limit: hourMax,
    keyGenerator: aiUserKeyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: true,
    store: hourStore,
    message: `Hourly AI quota exceeded (${hourMax} requests per hour per user).`,
    handler: buildRateLimitHandler('hour'),
  });

  const voiceMinuteLimiter = rateLimit({
    windowMs: minuteWindowMs,
    limit: voiceMinuteMax,
    keyGenerator: aiUserKeyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: true,
    store: voiceMinuteStore,
    message: `Voice rate limit exceeded (${voiceMinuteMax} requests per minute per user).`,
    handler: buildRateLimitHandler('minute'),
  });

  const voiceHourLimiter = rateLimit({
    windowMs: hourWindowMs,
    limit: voiceHourMax,
    keyGenerator: aiUserKeyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: true,
    store: voiceHourStore,
    message: `Hourly voice quota exceeded (${voiceHourMax} requests per hour per user).`,
    handler: buildRateLimitHandler('hour'),
  });

  return { aiMinuteLimiter, aiHourLimiter, voiceMinuteLimiter, voiceHourLimiter };
}

const { aiMinuteLimiter, aiHourLimiter, voiceMinuteLimiter, voiceHourLimiter } =
  createAiRateLimiters();

export { aiMinuteLimiter, aiHourLimiter, voiceMinuteLimiter, voiceHourLimiter };

