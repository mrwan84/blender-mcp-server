/**
 * Single-producer/single-consumer awaitable queue. Used for streaming response
 * frames or events to a tool/resource handler that wants to fan them out as
 * an async iterable.
 *
 * @template T
 */
export class AsyncQueue {
  constructor() {
    /** @type {T[]} */
    this.buffer = [];
    /** @type {Array<(v: IteratorResult<T>) => void>} */
    this.resolvers = [];
    this.closed = false;
    /** @type {Error | null} */
    this.error = null;
  }

  /** @param {T} value */
  push(value) {
    if (this.closed) return;
    const resolver = this.resolvers.shift();
    if (resolver) resolver({ value, done: false });
    else this.buffer.push(value);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    for (const r of this.resolvers) r({ value: undefined, done: true });
    this.resolvers = [];
  }

  /** @param {Error} err */
  fail(err) {
    if (this.closed) return;
    this.closed = true;
    this.error = err;
    for (const r of this.resolvers) r({ value: undefined, done: true });
    this.resolvers = [];
  }

  [Symbol.asyncIterator]() {
    return {
      next: () => {
        if (this.error) return Promise.reject(this.error);
        if (this.buffer.length > 0) {
          return Promise.resolve({ value: this.buffer.shift(), done: false });
        }
        if (this.closed) return Promise.resolve({ value: undefined, done: true });
        return new Promise((resolve) => this.resolvers.push(resolve));
      },
      return: () => {
        this.close();
        return Promise.resolve({ value: undefined, done: true });
      },
    };
  }
}
