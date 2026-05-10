import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import { childLogger } from '../utils/logger.js';
import { ConnectionError } from '../utils/errors.js';

/**
 * BridgeTransport: low-level WebSocket lifecycle.
 * Responsibilities:
 *   - connect() / disconnect()
 *   - automatic reconnect with exponential backoff
 *   - heartbeat (WS ping every interval; terminate on silence)
 *   - emit raw inbound frames as 'message' events
 *   - emit lifecycle events: 'open', 'close', 'reconnecting', 'error'
 *
 * It deliberately knows nothing about JSON-RPC — that's RpcCorrelator's job.
 */
export class BridgeTransport extends EventEmitter {
  /**
   * @param {{
   *   host: string,
   *   port: number,
   *   path: string,
   *   heartbeatIntervalMs: number,
   *   heartbeatTimeoutMs: number,
   *   reconnectBaseMs: number,
   *   reconnectMaxMs: number,
   * }} opts
   */
  constructor(opts) {
    super();
    this.opts = opts;
    this.url = `ws://${opts.host}:${opts.port}${opts.path}`;
    this.log = childLogger({ component: 'transport', url: this.url });

    /** @type {WebSocket | null} */
    this.ws = null;
    /** @type {NodeJS.Timeout | null} */
    this.pingTimer = null;
    /** @type {NodeJS.Timeout | null} */
    this.aliveTimer = null;
    /** @type {NodeJS.Timeout | null} */
    this.reconnectTimer = null;

    this.shouldRun = false;
    this.reconnectAttempts = 0;
    this.connectedOnce = false;
    /** @type {Promise<void> | null} */
    this.connectingPromise = null;

    // Default no-op 'error' listener so that emitting 'error' without an
    // external subscriber doesn't crash the process (Node treats an
    // unhandled EventEmitter 'error' as a fatal exception). The error has
    // already been logged via this.log.warn, and connection lifecycle is
    // surfaced through the connect() promise + reconnect loop.
    this.on('error', () => {});
  }

  /** Returns true when WebSocket is OPEN. */
  isOpen() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Begin the connect-and-stay-connected loop. Resolves on first successful
   * connection. Subsequent disconnects are handled silently with backoff.
   */
  async connect() {
    if (this.shouldRun) {
      // Already running — wait for current attempt to finish.
      if (this.connectingPromise) return this.connectingPromise;
      return;
    }
    this.shouldRun = true;
    return this.openOnce();
  }

  /**
   * Internal: open a single WebSocket and wire its handlers.
   * Resolves when the socket opens; rejects if it fails before opening.
   */
  openOnce() {
    if (this.connectingPromise) return this.connectingPromise;

    this.connectingPromise = new Promise((resolve, reject) => {
      this.log.info('opening websocket');
      const ws = new WebSocket(this.url, { handshakeTimeout: 10_000 });
      this.ws = ws;

      let settled = false;
      const settleOpen = () => {
        if (settled) return;
        settled = true;
        this.connectingPromise = null;
        this.reconnectAttempts = 0;
        this.connectedOnce = true;
        this.startHeartbeat();
        this.emit('open');
        resolve();
      };
      const settleError = (err) => {
        if (settled) return;
        settled = true;
        this.connectingPromise = null;
        if (this.connectedOnce) {
          // Already had a successful connection — don't reject the connect()
          // promise; just reconnect silently.
          this.scheduleReconnect();
          resolve();
        } else {
          reject(err);
        }
      };

      ws.on('open', settleOpen);
      ws.on('error', (err) => {
        this.log.warn({ err: err.message }, 'websocket error');
        this.emit('error', err);
        settleError(new ConnectionError(`WebSocket error: ${err.message}`));
      });
      ws.on('close', (code, reason) => {
        this.log.info({ code, reason: reason.toString() }, 'websocket closed');
        this.stopHeartbeat();
        this.emit('close', code);
        if (this.shouldRun) this.scheduleReconnect();
      });
      ws.on('pong', () => {
        this.resetAliveTimer();
      });
      ws.on('message', (raw) => {
        try {
          const text = typeof raw === 'string' ? raw : raw.toString('utf8');
          this.emit('message', text);
        } catch (err) {
          this.log.error({ err }, 'error decoding inbound frame');
        }
      });
    });

    return this.connectingPromise;
  }

  scheduleReconnect() {
    if (!this.shouldRun) return;
    if (this.reconnectTimer) return;
    const exp = Math.min(
      this.opts.reconnectBaseMs * 2 ** this.reconnectAttempts,
      this.opts.reconnectMaxMs,
    );
    const jitter = Math.random() * this.opts.reconnectBaseMs;
    const delay = exp + jitter;
    this.reconnectAttempts += 1;
    this.log.info({ attempt: this.reconnectAttempts, delayMs: Math.round(delay) }, 'reconnecting');
    this.emit('reconnecting', { attempt: this.reconnectAttempts, delayMs: delay });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openOnce().catch((err) => {
        this.log.warn({ err: err.message }, 'reconnect attempt failed');
      });
    }, delay);
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.resetAliveTimer();
    this.pingTimer = setInterval(() => {
      if (this.isOpen()) {
        try {
          this.ws.ping();
        } catch (err) {
          this.log.warn({ err: err.message }, 'ping failed');
        }
      }
    }, this.opts.heartbeatIntervalMs);
  }

  resetAliveTimer() {
    if (this.aliveTimer) clearTimeout(this.aliveTimer);
    this.aliveTimer = setTimeout(() => {
      this.log.warn('heartbeat timeout — terminating socket');
      try {
        this.ws?.terminate();
      } catch {
        /* ignore */
      }
    }, this.opts.heartbeatTimeoutMs);
  }

  stopHeartbeat() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.aliveTimer) {
      clearTimeout(this.aliveTimer);
      this.aliveTimer = null;
    }
  }

  /**
   * Send a JSON-serializable value as a WebSocket text frame.
   * @param {unknown} payload
   */
  send(payload) {
    if (!this.isOpen()) {
      throw new ConnectionError('Bridge not connected');
    }
    const text = JSON.stringify(payload);
    this.ws.send(text);
  }

  /** Stop everything and close the socket. Safe to call multiple times. */
  async disconnect() {
    this.shouldRun = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopHeartbeat();
    if (this.ws) {
      try {
        this.ws.close(1000, 'shutdown');
      } catch {
        /* ignore */
      }
      this.ws = null;
    }
  }
}
