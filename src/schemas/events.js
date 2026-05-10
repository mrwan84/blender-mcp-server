import { z } from 'zod';

export const SubscribeSceneUpdatesInput = z.object({
  scene: z.string().optional(),
  watch: z
    .object({
      objects: z.boolean().default(true),
      materials: z.boolean().default(true),
      world: z.boolean().default(false),
    })
    .default({ objects: true, materials: true, world: false }),
  /**
   * MCP doesn't natively stream tool-call results, so the client passes a
   * `callback_url` (or stays connected via the resource subscription model).
   * For this server, we return a subscription_id and emit events that the
   * server forwards via MCP's `notifications/resources/updated`.
   */
});

export const SubscribeRenderProgressInput = z.object({});
export const SubscribeSelectionChangesInput = z.object({});

export const UnsubscribeInput = z.object({
  subscription_id: z.string().min(1),
});
