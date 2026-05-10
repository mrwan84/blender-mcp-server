import { describe, it, expect } from 'vitest';
import { RateLimiter } from '../../../src/middleware/rate-limit.js';
import { RateLimitError } from '../../../src/utils/errors.js';

describe('RateLimiter', () => {
  it('allows up to capacity requests in a burst', () => {
    const lim = new RateLimiter({ capacity: 3, refillPerSec: 1 });
    expect(() => lim.consume('object')).not.toThrow();
    expect(() => lim.consume('object')).not.toThrow();
    expect(() => lim.consume('object')).not.toThrow();
    expect(() => lim.consume('object')).toThrow(RateLimitError);
  });

  it('tracks separate buckets per category', () => {
    const lim = new RateLimiter({ capacity: 1, refillPerSec: 0.001 });
    expect(() => lim.consume('object')).not.toThrow();
    // Object bucket exhausted, but mesh bucket is independent.
    expect(() => lim.consume('mesh')).not.toThrow();
    expect(() => lim.consume('object')).toThrow(RateLimitError);
  });

  it('refills over time', async () => {
    const lim = new RateLimiter({ capacity: 1, refillPerSec: 1000 });
    expect(() => lim.consume('x')).not.toThrow();
    expect(() => lim.consume('x')).toThrow(RateLimitError);
    await new Promise((r) => setTimeout(r, 5));
    // After ~5ms with refill 1000/sec, ~5 tokens have been added (capped at capacity=1)
    expect(() => lim.consume('x')).not.toThrow();
  });

  it('reports retryAfterMs in error data', () => {
    const lim = new RateLimiter({ capacity: 1, refillPerSec: 1 });
    lim.consume('x');
    try {
      lim.consume('x');
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(RateLimitError);
      expect(typeof err.data.retryAfterMs).toBe('number');
      expect(err.data.retryAfterMs).toBeGreaterThan(0);
    }
  });
});
