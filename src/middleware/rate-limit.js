import { RateLimitError } from '../utils/errors.js';

/**
 * In-memory token-bucket rate limiter, keyed by category name.
 *
 * Each bucket has:
 *   - capacity: maximum tokens (max burst)
 *   - refillPerSec: tokens added per second
 *   - tokens: current token count (float, refilled on consume)
 *
 * On call to `consume(category)`:
 *   - refill based on elapsed time since last update
 *   - if tokens >= 1, decrement and allow
 *   - else throw RateLimitError with retry-after hint
 *
 * Categories share buckets so all `object.*` tools draw from one budget,
 * preventing a single agent from monopolizing the bridge.
 */
export class RateLimiter {
  /**
   * @param {{ capacity: number, refillPerSec: number }} cfg
   */
  constructor(cfg) {
    this.capacity = cfg.capacity;
    this.refillPerSec = cfg.refillPerSec;
    /** @type {Map<string, { tokens: number, last: number }>} */
    this.buckets = new Map();
  }

  /**
   * Atomically refill and consume one token from the named bucket.
   * @param {string} category
   */
  consume(category) {
    const now = performance.now();
    const bucket = this.buckets.get(category) ?? { tokens: this.capacity, last: now };
    const elapsedSec = (now - bucket.last) / 1000;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsedSec * this.refillPerSec);
    bucket.last = now;
    if (bucket.tokens < 1) {
      const deficit = 1 - bucket.tokens;
      const retryAfterMs = Math.ceil((deficit / this.refillPerSec) * 1000);
      this.buckets.set(category, bucket);
      throw new RateLimitError(`Rate limit exceeded for category '${category}'`, {
        category,
        retryAfterMs,
      });
    }
    bucket.tokens -= 1;
    this.buckets.set(category, bucket);
  }

  /** Test/diagnostic: peek current bucket state. */
  inspect(category) {
    return this.buckets.get(category);
  }
}

let singleton = null;
/** @param {{ capacity: number, refillPerSec: number }} cfg */
export const getRateLimiter = (cfg) => {
  if (!singleton) singleton = new RateLimiter(cfg);
  return singleton;
};

export const resetRateLimiterForTests = () => {
  singleton = null;
};
