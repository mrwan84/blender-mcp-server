import { describe, it, expect } from 'vitest';
import { AsyncQueue } from '../../../src/utils/async-queue.js';

describe('AsyncQueue', () => {
  it('iterates pushed values', async () => {
    const q = new AsyncQueue();
    q.push(1);
    q.push(2);
    q.push(3);
    q.close();
    const out = [];
    for await (const v of q) out.push(v);
    expect(out).toEqual([1, 2, 3]);
  });

  it('awaits values pushed after iteration starts', async () => {
    const q = new AsyncQueue();
    setTimeout(() => {
      q.push('a');
      q.push('b');
      q.close();
    }, 5);
    const out = [];
    for await (const v of q) out.push(v);
    expect(out).toEqual(['a', 'b']);
  });

  it('propagates failures', async () => {
    const q = new AsyncQueue();
    q.fail(new Error('boom'));
    await expect(
      (async () => {
        for await (const _ of q) {
          // unreachable
        }
      })(),
    ).rejects.toThrow('boom');
  });
});
