import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { MockBridge } from './mock-bridge.js';
import { BlenderClient, resetBlenderClientForTests } from '../../src/blender-client.js';
import { buildSceneTools } from '../../src/tools/scene.js';
import { buildObjectTools } from '../../src/tools/object.js';
import { buildMaterialTools } from '../../src/tools/material.js';
import { resetRateLimiterForTests } from '../../src/middleware/rate-limit.js';

/**
 * Smoke-test a tool from each foundational category by invoking its handler
 * against a mock bridge. The handlers are wrapped in middleware (validation,
 * logging, rate-limit) so this exercises the full request path short of the
 * MCP server itself.
 */
describe('Tool handlers end-to-end', () => {
  let bridge;
  let client;

  beforeAll(async () => {
    bridge = new MockBridge();
    await bridge.start();

    bridge.on('scene.list', () => ({
      scenes: [{ name: 'Scene', frame_start: 1, frame_end: 250, frame_current: 1, fps: 24, active_camera: null, object_count: 3 }],
      active: 'Scene',
    }));
    bridge.on('object.create', (params) => ({
      name: params.name ?? 'Cube',
      type: 'MESH',
      location: params.location ?? [0, 0, 0],
    }));
    bridge.on('object.list', () => ({
      scene: 'Scene',
      count: 0,
      objects: [],
    }));
    bridge.on('material.create', (params) => ({
      name: params.name,
      use_nodes: true,
      diffuse_color: [...params.base_color],
      node_count: 4,
      users: 0,
    }));

    client = new BlenderClient({
      bridge: {
        host: '127.0.0.1',
        port: bridge.port,
        path: '/mcp',
        rpcTimeoutMs: 2_000,
        heartbeatIntervalMs: 5_000,
        heartbeatTimeoutMs: 10_000,
        reconnectBaseMs: 50,
        reconnectMaxMs: 500,
      },
    });
    await client.connect();
  });

  afterAll(async () => {
    await client?.disconnect();
    await bridge?.stop();
    resetBlenderClientForTests();
    resetRateLimiterForTests();
  });

  it('list_scenes returns the mock payload', async () => {
    const tool = buildSceneTools(client).find((t) => t.name === 'list_scenes');
    const resp = await tool.handler({});
    expect(resp.isError).toBeFalsy();
    const result = JSON.parse(resp.content[0].text);
    expect(result.active).toBe('Scene');
    expect(result.scenes[0].name).toBe('Scene');
  });

  it('create_object calls the bridge with validated args', async () => {
    const tool = buildObjectTools(client).find((t) => t.name === 'create_object');
    const resp = await tool.handler({ type: 'cube', name: 'Hero', location: [0, 0, 1] });
    expect(resp.isError).toBeFalsy();
    const result = JSON.parse(resp.content[0].text);
    expect(result.name).toBe('Hero');
    expect(result.location).toEqual([0, 0, 1]);
  });

  it('create_object rejects invalid args', async () => {
    const tool = buildObjectTools(client).find((t) => t.name === 'create_object');
    const resp = await tool.handler({ type: 'not-a-type' });
    expect(resp.isError).toBe(true);
    const payload = JSON.parse(resp.content[0].text);
    expect(payload.error.code).toBe('VALIDATION_ERROR');
  });

  it('create_material round-trips defaults', async () => {
    const tool = buildMaterialTools(client).find((t) => t.name === 'create_material');
    const resp = await tool.handler({ name: 'Steel' });
    expect(resp.isError).toBeFalsy();
    const result = JSON.parse(resp.content[0].text);
    expect(result.name).toBe('Steel');
  });
});
