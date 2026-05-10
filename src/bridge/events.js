import { newShortId } from '../utils/id.js';
import { childLogger } from '../utils/logger.js';

/**
 * SubscriptionManager: client-side registry of active subscriptions.
 *
 * The pattern is:
 *   1. Client calls bridge `system.subscribe` with a topic, gets a subscriptionId.
 *   2. Bridge then sends `event.{topic}` frames carrying that subscriptionId.
 *   3. SubscriptionManager dispatches each event to the registered handler.
 *
 * This module is transport-agnostic: the actual subscribe/unsubscribe RPC
 * calls are made by BlenderClient — this just owns the in-memory map and
 * provides the dispatch hook.
 */
export class SubscriptionManager {
  constructor() {
    /** @type {Map<string, { topic: string, handler: (payload: unknown) => void }>} */
    this.subs = new Map();
    this.log = childLogger({ component: 'subscriptions' });
  }

  /**
   * Register a local subscription. Caller must separately ask the bridge to
   * subscribe; this method just records the handler.
   *
   * @param {string} subscriptionId
   * @param {string} topic
   * @param {(payload: unknown) => void} handler
   */
  add(subscriptionId, topic, handler) {
    this.subs.set(subscriptionId, { topic, handler });
    this.log.debug({ subscriptionId, topic }, 'subscription registered');
  }

  /** @param {string} subscriptionId */
  remove(subscriptionId) {
    this.subs.delete(subscriptionId);
    this.log.debug({ subscriptionId }, 'subscription removed');
  }

  /**
   * Dispatch an inbound event to its handler.
   * @param {{ method: string, subscriptionId: string, payload: unknown }} ev
   */
  dispatch(ev) {
    const sub = this.subs.get(ev.subscriptionId);
    if (!sub) {
      this.log.warn({ subscriptionId: ev.subscriptionId }, 'event for unknown subscription');
      return;
    }
    try {
      sub.handler(ev.payload);
    } catch (err) {
      this.log.error({ err, subscriptionId: ev.subscriptionId }, 'subscription handler threw');
    }
  }

  /** Generate a new client-side subscription id. */
  newId() {
    return newShortId('sub');
  }

  /** Drop all subscriptions (used on disconnect / shutdown). */
  clear() {
    this.subs.clear();
  }

  size() {
    return this.subs.size;
  }
}
