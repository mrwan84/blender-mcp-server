import { describe, it, expect } from 'vitest';
import {
  RpcRequestSchema,
  RpcResponseSchema,
  RpcEventSchema,
  InboundFrameSchema,
} from '../../../src/bridge/messages.js';

describe('RpcRequestSchema', () => {
  it('validates a well-formed request', () => {
    const r = RpcRequestSchema.parse({
      jsonrpc: '2.0',
      id: 'abc',
      method: 'object.create',
      params: { type: 'cube' },
    });
    expect(r.method).toBe('object.create');
  });
  it('rejects wrong jsonrpc version', () => {
    expect(
      RpcRequestSchema.safeParse({ jsonrpc: '1.0', id: 'a', method: 'x' }).success,
    ).toBe(false);
  });
  it('rejects missing method', () => {
    expect(RpcRequestSchema.safeParse({ jsonrpc: '2.0', id: 'a' }).success).toBe(false);
  });
});

describe('RpcResponseSchema', () => {
  it('validates a result frame', () => {
    expect(
      RpcResponseSchema.safeParse({ jsonrpc: '2.0', id: 'a', result: 42 }).success,
    ).toBe(true);
  });
  it('validates an error frame', () => {
    expect(
      RpcResponseSchema.safeParse({
        jsonrpc: '2.0',
        id: 'a',
        error: { code: -32000, message: 'oops' },
      }).success,
    ).toBe(true);
  });
  it('rejects frame missing both result and error', () => {
    expect(RpcResponseSchema.safeParse({ jsonrpc: '2.0', id: 'a' }).success).toBe(false);
  });
});

describe('RpcEventSchema', () => {
  it('validates an event frame', () => {
    expect(
      RpcEventSchema.safeParse({
        jsonrpc: '2.0',
        method: 'event.scene_updates',
        params: { subscriptionId: 's-1', payload: {} },
      }).success,
    ).toBe(true);
  });
  it('rejects non-event method names', () => {
    expect(
      RpcEventSchema.safeParse({
        jsonrpc: '2.0',
        method: 'object.create',
        params: { subscriptionId: 's-1', payload: {} },
      }).success,
    ).toBe(false);
  });
});

describe('InboundFrameSchema (response | event)', () => {
  it('accepts both response and event shapes', () => {
    expect(
      InboundFrameSchema.safeParse({ jsonrpc: '2.0', id: 'a', result: 1 }).success,
    ).toBe(true);
    expect(
      InboundFrameSchema.safeParse({
        jsonrpc: '2.0',
        method: 'event.x',
        params: { subscriptionId: 's', payload: null },
      }).success,
    ).toBe(true);
  });
});
