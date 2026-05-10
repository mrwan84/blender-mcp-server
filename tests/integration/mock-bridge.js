import { WebSocketServer } from 'ws';

/**
 * In-process WebSocket server that mimics the Blender bridge for tests.
 *
 * Usage:
 *   const bridge = new MockBridge();
 *   await bridge.start();
 *   bridge.on('object.create', (params) => ({ name: 'Cube', ...params }));
 *   // run client tests against bridge.url
 *   await bridge.stop();
 *
 * It replies to JSON-RPC requests using registered handlers, supports
 * subscriptions (system.subscribe/unsubscribe), and can simulate events.
 */
export class MockBridge {
  constructor({ port = 0, path = '/mcp' } = {}) {
    this.port = port;
    this.path = path;
    this.handlers = new Map();
    this.connections = new Set();
    this.subscriptions = new Map(); // subId -> {topic, ws}
    this.wss = null;
    this.url = null;
  }

  on(method, handler) {
    this.handlers.set(method, handler);
    return this;
  }

  async start() {
    return new Promise((resolve, reject) => {
      this.wss = new WebSocketServer({ port: this.port, path: this.path });
      this.wss.on('listening', () => {
        const addr = this.wss.address();
        this.port = typeof addr === 'object' && addr ? addr.port : this.port;
        this.url = `ws://127.0.0.1:${this.port}${this.path}`;
        resolve();
      });
      this.wss.on('error', reject);
      this.wss.on('connection', (ws) => this._onConnection(ws));
    });
  }

  _onConnection(ws) {
    this.connections.add(ws);
    ws.on('close', () => {
      this.connections.delete(ws);
      // Drop any subs tied to this ws
      for (const [id, e] of this.subscriptions) {
        if (e.ws === ws) this.subscriptions.delete(id);
      }
    });
    ws.on('message', (raw) => this._onMessage(ws, raw.toString('utf8')));
  }

  _send(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      /* ignore */
    }
  }

  _onMessage(ws, text) {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      this._send(ws, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'parse error' },
      });
      return;
    }
    const { id, method, params } = msg;

    if (method === 'system.ping') {
      this._send(ws, { jsonrpc: '2.0', id, result: { ok: true } });
      return;
    }
    if (method === 'system.subscribe') {
      this.subscriptions.set(params.subscriptionId, { topic: params.topic, ws });
      this._send(ws, {
        jsonrpc: '2.0',
        id,
        result: { subscribed: true, subscriptionId: params.subscriptionId },
      });
      return;
    }
    if (method === 'system.unsubscribe') {
      this.subscriptions.delete(params.subscriptionId);
      this._send(ws, {
        jsonrpc: '2.0',
        id,
        result: { unsubscribed: true, subscriptionId: params.subscriptionId },
      });
      return;
    }

    const handler = this.handlers.get(method);
    if (!handler) {
      this._send(ws, {
        jsonrpc: '2.0',
        id,
        error: { code: -32008, message: `Unknown method: ${method}` },
      });
      return;
    }
    Promise.resolve()
      .then(() => handler(params, { ws }))
      .then((result) => this._send(ws, { jsonrpc: '2.0', id, result }))
      .catch((err) =>
        this._send(ws, {
          jsonrpc: '2.0',
          id,
          error: { code: err.code ?? -32001, message: err.message ?? String(err) },
        }),
      );
  }

  /** Emit an event to every subscriber on a topic. */
  emit(topic, payload) {
    for (const [id, sub] of this.subscriptions) {
      if (sub.topic !== topic) continue;
      this._send(sub.ws, {
        jsonrpc: '2.0',
        method: `event.${topic}`,
        params: { subscriptionId: id, payload },
      });
    }
  }

  /** Forcibly close all client connections (used to test reconnect). */
  closeAll() {
    for (const ws of this.connections) {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    }
  }

  async stop() {
    this.closeAll();
    if (this.wss) {
      await new Promise((resolve) => this.wss.close(resolve));
      this.wss = null;
    }
  }
}
