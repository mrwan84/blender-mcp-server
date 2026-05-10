import { EventEmitter } from 'node:events';
import { BridgeTransport } from './bridge/transport.js';
import { RpcCorrelator } from './bridge/rpc.js';
import { SubscriptionManager } from './bridge/events.js';
import { InternalMethods } from './bridge/messages.js';
import { childLogger } from './utils/logger.js';
import { ConnectionError } from './utils/errors.js';

/**
 * BlenderClient — high-level facade tying transport + RPC + subscriptions.
 * This is what the rest of the server (tools, resources, services) uses.
 *
 * Responsibilities:
 *   - connect() / disconnect()
 *   - call(method, params, opts) — typed RPC call
 *   - subscribe(topic, handler) — returns subscriptionId
 *   - unsubscribe(subscriptionId)
 *   - emits 'connected' / 'disconnected' / 'reconnecting' lifecycle events
 *
 * On reconnect, all previously registered subscriptions are automatically
 * re-installed at the bridge so the client side never has to re-subscribe.
 */
export class BlenderClient extends EventEmitter {
  /**
   * @param {{
   *   bridge: {
   *     host: string, port: number, path: string,
   *     rpcTimeoutMs: number,
   *     heartbeatIntervalMs: number, heartbeatTimeoutMs: number,
   *     reconnectBaseMs: number, reconnectMaxMs: number,
   *   }
   * }} cfg
   */
  constructor(cfg) {
    super();
    this.cfg = cfg.bridge;
    this.log = childLogger({ component: 'blender-client' });

    this.transport = new BridgeTransport({
      host: this.cfg.host,
      port: this.cfg.port,
      path: this.cfg.path,
      heartbeatIntervalMs: this.cfg.heartbeatIntervalMs,
      heartbeatTimeoutMs: this.cfg.heartbeatTimeoutMs,
      reconnectBaseMs: this.cfg.reconnectBaseMs,
      reconnectMaxMs: this.cfg.reconnectMaxMs,
    });

    this.subs = new SubscriptionManager();

    this.rpc = new RpcCorrelator({
      transport: this.transport,
      defaultTimeoutMs: this.cfg.rpcTimeoutMs,
      onEvent: (ev) => this.subs.dispatch(ev),
    });

    this.transport.on('open', async () => {
      this.emit('connected');
      await this.reinstallSubscriptions().catch((err) =>
        this.log.warn({ err: err.message }, 'failed to reinstall subscriptions'),
      );
    });
    this.transport.on('close', () => this.emit('disconnected'));
    this.transport.on('reconnecting', (info) => this.emit('reconnecting', info));
  }

  /**
   * @param {string} method
   * @param {unknown} [params]
   * @param {{ timeoutMs?: number, signal?: AbortSignal }} [opts]
   */
  async call(method, params, opts) {
    return this.rpc.call(method, params ?? {}, opts ?? {});
  }

  /**
   * Subscribe to a bridge topic. Returns a `subscriptionId` that should be
   * passed back to {@link unsubscribe} when no longer needed.
   *
   * @param {string} topic     e.g. "scene_updates", "render_progress"
   * @param {(payload: unknown) => void} handler
   * @returns {Promise<string>}
   */
  async subscribe(topic, handler) {
    const subscriptionId = this.subs.newId();
    this.subs.add(subscriptionId, topic, handler);
    try {
      await this.rpc.call(InternalMethods.Subscribe, { topic, subscriptionId });
    } catch (err) {
      this.subs.remove(subscriptionId);
      throw err;
    }
    return subscriptionId;
  }

  /** @param {string} subscriptionId */
  async unsubscribe(subscriptionId) {
    if (!this.subs.size()) return;
    try {
      await this.rpc.call(InternalMethods.Unsubscribe, { subscriptionId });
    } finally {
      this.subs.remove(subscriptionId);
    }
  }

  /**
   * On reconnect, replay every active subscription so events resume flowing.
   * Failures are logged but never thrown — subscription replay should not
   * block the rest of the client.
   */
  async reinstallSubscriptions() {
    if (!this.subs.size()) return;
    this.log.info({ count: this.subs.size() }, 'reinstalling subscriptions');
    for (const [subscriptionId, sub] of this.subs.subs.entries()) {
      try {
        await this.rpc.call(InternalMethods.Subscribe, {
          topic: sub.topic,
          subscriptionId,
        });
      } catch (err) {
        this.log.warn(
          { err: err.message, subscriptionId, topic: sub.topic },
          'subscription replay failed',
        );
      }
    }
  }

  /**
   * Open the connection and resolve once the WS is OPEN. The first connect
   * attempt rejects on hard failure (e.g. port closed) so server bootstrap
   * can fail loudly. After the first success, transient failures are
   * absorbed by the auto-reconnect loop.
   */
  async connect() {
    await this.transport.connect();
  }

  isConnected() {
    return this.transport.isOpen();
  }

  async disconnect() {
    this.subs.clear();
    this.rpc.failAllPending(new ConnectionError('Client shutting down'));
    await this.transport.disconnect();
  }
}

let singleton = null;

/**
 * Process-wide BlenderClient singleton.
 *
 * @param {import('./config/schema.js').ConfigSchema | { bridge: any }} cfg
 */
export const getBlenderClient = (cfg) => {
  if (!singleton) singleton = new BlenderClient(cfg);
  return singleton;
};

/** Test-only reset hook. */
export const resetBlenderClientForTests = () => {
  singleton = null;
};
