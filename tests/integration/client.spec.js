import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MockBridge } from './mock-bridge.js';
import { BlenderClient } from '../../src/blender-client.js';

const cfg = (port) => ({
  bridge: {
    host: '127.0.0.1',
    port,
    path: '/mcp',
    rpcTimeoutMs: 2_000,
    heartbeatIntervalMs: 5_000,
    heartbeatTimeoutMs: 10_000,
    reconnectBaseMs: 50,
    reconnectMaxMs: 500,
  },
});

describe('BlenderClient end-to-end against mock bridge', () => {
  let bridge;
  let client;

  beforeEach(async () => {
    bridge = new MockBridge();
    await bridge.start();
  });

  afterEach(async () => {
    if (client) {
      await client.disconnect();
      client = null;
    }
    await bridge.stop();
  });

  it('connects and round-trips a simple call', async () => {
    bridge.on('object.create', (params) => ({ name: params.name ?? 'Cube', type: params.type }));
    client = new BlenderClient(cfg(bridge.port));
    await client.connect();
    expect(client.isConnected()).toBe(true);
    const result = await client.call('object.create', { type: 'cube', name: 'TestCube' });
    expect(result).toEqual({ name: 'TestCube', type: 'cube' });
  });

  it('rejects unknown methods with a typed error', async () => {
    client = new BlenderClient(cfg(bridge.port));
    await client.connect();
    await expect(client.call('does.not.exist', {})).rejects.toMatchObject({
      code: 'BRIDGE_PROTOCOL_ERROR',
    });
  });

  it('times out when the bridge never responds', async () => {
    bridge.on('slow.task', () => new Promise(() => {}));
    client = new BlenderClient({
      bridge: { ...cfg(bridge.port).bridge, rpcTimeoutMs: 100 },
    });
    await client.connect();
    await expect(client.call('slow.task', {})).rejects.toMatchObject({
      code: 'TIMEOUT_ERROR',
    });
  });

  it('reinstalls subscriptions on reconnect', async () => {
    const events = [];
    client = new BlenderClient(cfg(bridge.port));
    await client.connect();
    const subId = await client.subscribe('selection_changes', (payload) => events.push(payload));
    expect(typeof subId).toBe('string');

    bridge.emit('selection_changes', { selected: ['Cube'] });
    await new Promise((r) => setTimeout(r, 50));
    expect(events.length).toBe(1);

    // Force a disconnect and let the client reconnect.
    bridge.closeAll();
    await new Promise((r) => setTimeout(r, 200));
    expect(client.isConnected()).toBe(true);

    bridge.emit('selection_changes', { selected: ['Cube', 'Camera'] });
    await new Promise((r) => setTimeout(r, 50));
    expect(events.length).toBe(2);
    expect(events[1]).toEqual({ selected: ['Cube', 'Camera'] });
  });

  it('drops a subscription after unsubscribe', async () => {
    const events = [];
    client = new BlenderClient(cfg(bridge.port));
    await client.connect();
    const subId = await client.subscribe('render_progress', (p) => events.push(p));
    bridge.emit('render_progress', { phase: 'init' });
    await new Promise((r) => setTimeout(r, 30));
    await client.unsubscribe(subId);
    bridge.emit('render_progress', { phase: 'complete' });
    await new Promise((r) => setTimeout(r, 30));
    expect(events.length).toBe(1);
  });
});
