import { childLogger } from '../utils/logger.js';

/**
 * Tracks active subscriptions exposed via MCP tools. We keep a small in-memory
 * ring buffer of recent events per subscription so that subsequent
 * `get_subscription_events`-style polls (or a future streaming MCP transport)
 * can replay them.
 *
 * Each entry:
 *   { id, topic, registeredAt, lastEventAt, events: [{ ts, payload }, ...] }
 */
export class SubscriptionRegistry {
  /** @param {import('./bus.js').EventBus} bus */
  constructor(bus) {
    this.bus = bus;
    this.log = childLogger({ component: 'subscription-registry' });
    /** @type {Map<string, {
     *   topic: string,
     *   registeredAt: number,
     *   lastEventAt: number | null,
     *   events: Array<{ ts: number, payload: unknown }>,
     * }>} */
    this.entries = new Map();
    this.maxBufferPerSub = 100;
  }

  async create(topic) {
    const { id, emitter } = await this.bus.register(topic);
    const entry = {
      topic,
      registeredAt: Date.now(),
      lastEventAt: null,
      events: [],
    };
    this.entries.set(id, entry);
    emitter.on('event', (payload) => {
      entry.lastEventAt = Date.now();
      entry.events.push({ ts: entry.lastEventAt, payload });
      while (entry.events.length > this.maxBufferPerSub) entry.events.shift();
    });
    emitter.on('close', () => {
      this.log.debug({ id }, 'subscription emitter closed');
    });
    this.log.info({ id, topic }, 'subscription created');
    return { id, topic };
  }

  list() {
    return Array.from(this.entries.entries()).map(([id, e]) => ({
      id,
      topic: e.topic,
      registered_at: e.registeredAt,
      last_event_at: e.lastEventAt,
      buffered_events: e.events.length,
    }));
  }

  /** Pull and clear buffered events for a subscription. */
  drain(id) {
    const entry = this.entries.get(id);
    if (!entry) return [];
    const events = entry.events;
    entry.events = [];
    return events;
  }

  async destroy(id) {
    this.entries.delete(id);
    await this.bus.unregister(id);
  }
}

let singleton = null;
/** @param {import('./bus.js').EventBus} bus */
export const getSubscriptionRegistry = (bus) => {
  if (!singleton) singleton = new SubscriptionRegistry(bus);
  return singleton;
};
export const resetSubscriptionRegistryForTests = () => {
  singleton = null;
};
