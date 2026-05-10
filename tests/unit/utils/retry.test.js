import { describe, it, expect } from 'vitest';
import { retry } from '../../../src/utils/retry.js';

describe('retry', () => {
  it('returns the value on first success', async () => {
    let calls = 0;
    const out = await retry(
      async () => {
        calls += 1;
        return 'ok';
      },
      { retries: 3, baseMs: 1, maxMs: 10 },
    );
    expect(out).toBe('ok');
    expect(calls).toBe(1);
  });

  it('retries until success', async () => {
    let calls = 0;
    const out = await retry(
      async (attempt) => {
        calls += 1;
        if (attempt < 2) throw new Error('not yet');
        return 'success';
      },
      { retries: 3, baseMs: 1, maxMs: 10 },
    );
    expect(out).toBe('success');
    expect(calls).toBe(3);
  });

  it('throws the last error after exhausting retries', async () => {
    await expect(
      retry(
        async () => {
          throw new Error('always fails');
        },
        { retries: 2, baseMs: 1, maxMs: 5 },
      ),
    ).rejects.toThrow('always fails');
  });

  it('respects shouldRetry predicate', async () => {
    let calls = 0;
    await expect(
      retry(
        async () => {
          calls += 1;
          throw new Error('non-retryable');
        },
        {
          retries: 5,
          baseMs: 1,
          maxMs: 5,
          shouldRetry: () => false,
        },
      ),
    ).rejects.toThrow('non-retryable');
    expect(calls).toBe(1);
  });
});
