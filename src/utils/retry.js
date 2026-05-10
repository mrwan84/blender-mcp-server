/**
 * @typedef {{
 *   retries: number,
 *   baseMs: number,
 *   maxMs: number,
 *   shouldRetry?: (err: unknown, attempt: number) => boolean,
 *   signal?: AbortSignal,
 * }} RetryOptions
 */

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('aborted'));
      return;
    }
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new Error('aborted'));
      },
      { once: true },
    );
  });

/**
 * Exponential backoff retry with jitter.
 * Backoff: min(base * 2^attempt, max) + jitter(0..base).
 * Throws the last error if all attempts fail.
 *
 * @template T
 * @param {(attempt: number) => Promise<T>} fn
 * @param {RetryOptions} opts
 * @returns {Promise<T>}
 */
export const retry = async (fn, opts) => {
  let lastError;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      const shouldRetry = opts.shouldRetry?.(err, attempt) ?? true;
      if (!shouldRetry || attempt === opts.retries) break;
      const exp = Math.min(opts.baseMs * 2 ** attempt, opts.maxMs);
      const jitter = Math.random() * opts.baseMs;
      await sleep(exp + jitter, opts.signal);
    }
  }
  throw lastError;
};

/**
 * Helper for an unbounded reconnect loop — exponential backoff with ceiling,
 * never gives up unless `signal` is aborted.
 *
 * @param {(attempt: number) => Promise<void>} fn
 * @param {number} baseMs
 * @param {number} maxMs
 * @param {AbortSignal=} signal
 */
export const forever = async (fn, baseMs, maxMs, signal) => {
  let attempt = 0;
  while (!signal?.aborted) {
    try {
      await fn(attempt);
      attempt = 0;
    } catch {
      const exp = Math.min(baseMs * 2 ** attempt, maxMs);
      const jitter = Math.random() * baseMs;
      try {
        await sleep(exp + jitter, signal);
      } catch {
        return;
      }
      attempt++;
    }
  }
};
