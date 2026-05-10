import { z } from 'zod';

/**
 * Wire-level JSON-RPC 2.0 schemas with the project's event extension.
 * Anything that crosses the WebSocket goes through these schemas — the bridge
 * refuses any frame that doesn't validate.
 *
 * Three message kinds:
 *   - Request:  { jsonrpc, id, method, params, meta? }
 *   - Response: { jsonrpc, id, result | error }
 *   - Event:    { jsonrpc, method: "event.*", params: { subscriptionId, payload } }
 */

export const RpcMetaSchema = z
  .object({
    timeout_ms: z.number().int().positive().optional(),
    request_id: z.string().optional(),
  })
  .partial()
  .optional();

export const RpcRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]),
  method: z.string().min(1),
  params: z.unknown().optional(),
  meta: RpcMetaSchema,
});

export const RpcErrorObjectSchema = z.object({
  code: z.number().int(),
  message: z.string(),
  data: z.unknown().optional(),
});

export const RpcResponseSchema = z
  .object({
    jsonrpc: z.literal('2.0'),
    id: z.union([z.string(), z.number(), z.null()]),
    result: z.unknown().optional(),
    error: RpcErrorObjectSchema.optional(),
  })
  .refine((m) => m.result !== undefined || m.error !== undefined, {
    message: 'Response must contain either result or error',
  });

export const RpcEventSchema = z.object({
  jsonrpc: z.literal('2.0'),
  method: z.string().startsWith('event.'),
  params: z.object({
    subscriptionId: z.string(),
    payload: z.unknown(),
  }),
});

/**
 * Inbound frame — could be a response (correlated by id) or an event
 * (no id; tagged by method prefix `event.`).
 */
export const InboundFrameSchema = z.union([RpcResponseSchema, RpcEventSchema]);

/** Sentinel methods the bridge speaks internally. */
export const InternalMethods = Object.freeze({
  Ping: 'system.ping',
  Pong: 'system.pong',
  Subscribe: 'system.subscribe',
  Unsubscribe: 'system.unsubscribe',
});
