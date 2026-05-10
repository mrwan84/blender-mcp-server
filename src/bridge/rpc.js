import { newRequestId } from '../utils/id.js';
import { childLogger } from '../utils/logger.js';
import {
  BlenderError,
  BridgeProtocolError,
  ConnectionError,
  NotFoundError,
  NotImplementedError,
  SecurityError,
  TimeoutError,
  ValidationError,
} from '../utils/errors.js';
import { InboundFrameSchema, RpcEventSchema, RpcResponseSchema } from './messages.js';

/**
 * RpcCorrelator: layers JSON-RPC request/response semantics on top of
 * BridgeTransport. Holds a pending-map keyed by request id; resolves or
 * rejects each pending call when its matching response arrives.
 *
 * Design notes:
 *   - On disconnect, every pending call is rejected with ConnectionError so
 *     callers don't hang forever.
 *   - Inbound frames that fail schema validation are logged and dropped.
 *   - Events (no `id`, method starts with `event.`) are forwarded to the
 *     event handler injected at construction time.
 */
export class RpcCorrelator {
  /**
   * @param {{
   *   transport: import('./transport.js').BridgeTransport,
   *   defaultTimeoutMs: number,
   *   onEvent: (frame: { method: string, subscriptionId: string, payload: unknown }) => void,
   * }} opts
   */
  constructor(opts) {
    this.transport = opts.transport;
    this.defaultTimeoutMs = opts.defaultTimeoutMs;
    this.onEvent = opts.onEvent;
    this.log = childLogger({ component: 'rpc' });

    /** @type {Map<string, { resolve: Function, reject: Function, timeout: NodeJS.Timeout, method: string }>} */
    this.pending = new Map();

    this.transport.on('message', (text) => this.handleMessage(text));
    this.transport.on('close', () => this.failAllPending(new ConnectionError('Bridge disconnected')));
  }

  /**
   * Issue an RPC call. Returns a Promise that resolves with the result or
   * rejects with a typed error (BlenderError, TimeoutError, ConnectionError).
   *
   * @param {string} method
   * @param {unknown} params
   * @param {{ timeoutMs?: number, signal?: AbortSignal }} [opts]
   */
  call(method, params, opts = {}) {
    if (!this.transport.isOpen()) {
      return Promise.reject(new ConnectionError('Bridge not connected'));
    }
    const id = newRequestId();
    const timeoutMs = opts.timeoutMs ?? this.defaultTimeoutMs;

    const frame = {
      jsonrpc: '2.0',
      id,
      method,
      params: params ?? {},
      meta: { timeout_ms: timeoutMs },
    };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new TimeoutError(`RPC '${method}' timed out after ${timeoutMs}ms`, {
            method,
            timeoutMs,
          }),
        );
      }, timeoutMs);

      const onAbort = () => {
        clearTimeout(timeout);
        this.pending.delete(id);
        reject(new ConnectionError('RPC aborted'));
      };
      opts.signal?.addEventListener('abort', onAbort, { once: true });

      this.pending.set(id, {
        resolve: (value) => {
          opts.signal?.removeEventListener('abort', onAbort);
          clearTimeout(timeout);
          resolve(value);
        },
        reject: (err) => {
          opts.signal?.removeEventListener('abort', onAbort);
          clearTimeout(timeout);
          reject(err);
        },
        timeout,
        method,
      });

      try {
        this.transport.send(frame);
      } catch (err) {
        this.pending.delete(id);
        clearTimeout(timeout);
        reject(err);
      }
    });
  }

  /**
   * @param {string} text
   */
  handleMessage(text) {
    let json;
    try {
      json = JSON.parse(text);
    } catch (err) {
      this.log.warn({ err: err.message, len: text.length }, 'invalid JSON frame');
      return;
    }
    const parsed = InboundFrameSchema.safeParse(json);
    if (!parsed.success) {
      this.log.warn(
        { issues: parsed.error.issues },
        'inbound frame failed schema validation',
      );
      return;
    }
    const frame = parsed.data;

    // Event vs Response disambiguation
    if (RpcEventSchema.safeParse(frame).success) {
      const ev = /** @type {z.infer<typeof RpcEventSchema>} */ (frame);
      try {
        this.onEvent({
          method: ev.method,
          subscriptionId: ev.params.subscriptionId,
          payload: ev.params.payload,
        });
      } catch (err) {
        this.log.error({ err }, 'event handler threw');
      }
      return;
    }

    const resp = RpcResponseSchema.safeParse(frame);
    if (!resp.success) {
      this.log.warn({ issues: resp.error.issues }, 'response missing fields');
      return;
    }
    const id = String(resp.data.id);
    const entry = this.pending.get(id);
    if (!entry) {
      this.log.warn({ id }, 'response with unknown id (already timed out?)');
      return;
    }
    this.pending.delete(id);

    if (resp.data.error) {
      const e = resp.data.error;
      const ctx = { data: e.data, method: entry.method };
      // Map JSON-RPC numeric codes (defined in blender/.../core/errors.py) to
      // their typed JS counterparts so consumers get sensible error categories.
      let mapped;
      switch (e.code) {
        case -32001:
          mapped = new BlenderError(e.message, ctx);
          break;
        case -32602:
          mapped = new ValidationError(e.message, ctx);
          break;
        case -32007:
          mapped = new NotFoundError(e.message, ctx);
          break;
        case -32006:
          mapped = new SecurityError(e.message, ctx);
          break;
        case -32008:
          mapped = new NotImplementedError(e.message, ctx);
          break;
        default:
          mapped = new BridgeProtocolError(e.message, { code: e.code, ...ctx });
          break;
      }
      entry.reject(mapped);
      return;
    }
    entry.resolve(resp.data.result);
  }

  /** @param {Error} err */
  failAllPending(err) {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timeout);
      try {
        entry.reject(err);
      } catch {
        /* ignore */
      }
      this.pending.delete(id);
    }
  }
}
