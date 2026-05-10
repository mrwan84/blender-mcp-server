import { defineTool } from '../middleware/logging.js';
import { getEventBus } from '../events/bus.js';
import { getSubscriptionRegistry } from '../events/subscriptions.js';
import {
  SubscribeSceneUpdatesInput,
  SubscribeRenderProgressInput,
  SubscribeSelectionChangesInput,
  UnsubscribeInput,
} from '../schemas/events.js';

/** @param {import('../blender-client.js').BlenderClient} blender */
export const buildEventTools = (blender) => {
  const bus = getEventBus(blender);
  const reg = getSubscriptionRegistry(bus);
  const t = (def) => defineTool(def, blender);

  return [
    t({
      name: 'subscribe_scene_updates',
      category: 'events',
      title: 'Subscribe Scene Updates',
      description:
        'Stream events when objects/materials/world change. Returns a subscription_id; ' +
        'events are buffered locally and can be drained via the subscription resource.',
      inputSchema: SubscribeSceneUpdatesInput,
      handler: async (args) => {
        await blender.call('events.configure_scene_watch', args);
        const sub = await reg.create('scene_updates');
        return { subscription_id: sub.id, topic: sub.topic };
      },
    }),
    t({
      name: 'subscribe_render_progress',
      category: 'events',
      title: 'Subscribe Render Progress',
      description:
        'Stream render progress events (frame, sample percentage, time remaining). ' +
        'Returns a subscription_id.',
      inputSchema: SubscribeRenderProgressInput,
      handler: async () => {
        const sub = await reg.create('render_progress');
        return { subscription_id: sub.id, topic: sub.topic };
      },
    }),
    t({
      name: 'subscribe_selection_changes',
      category: 'events',
      title: 'Subscribe Selection Changes',
      description: 'Stream events when the active selection changes in the viewport.',
      inputSchema: SubscribeSelectionChangesInput,
      handler: async () => {
        const sub = await reg.create('selection_changes');
        return { subscription_id: sub.id, topic: sub.topic };
      },
    }),
    t({
      name: 'unsubscribe',
      category: 'events',
      title: 'Unsubscribe',
      description: 'Tear down a subscription previously created by subscribe_*.',
      inputSchema: UnsubscribeInput,
      handler: async (args) => {
        await reg.destroy(args.subscription_id);
        return { success: true };
      },
    }),
  ];
};
