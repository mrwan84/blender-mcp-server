import { EventEmitter } from 'node:events';
import { newShortId } from '../utils/id.js';

/**
 * Server-side subscription registry. Bridge events arrive on a
 * BlenderClient subscription; we re-emit them locally so multiple consumers
 * (an MCP client subscribed via tool, internal services, tests) can listen.
 *
 * The shape:
 *   - register(topic) -> { id, emitter }: returns a one-shot emitter the caller
 *     can use to attach 'event' / 'close' listeners. The bus owns the bridge
 *     subscription lifecycle.
 *   - unregister(id): tears down the bridge subscription and the emitter.
 */
export class EventBus {
  /** @param {import('../blender-client.js').BlenderClient} blender */
  constructor(blender) {
    this.blender = blender;
    /** @type {Map<string, { topic: string, emitter: EventEmitter, bridgeSubId: string }>} */
    this.entries = new Map();
  }

  /**
   * @param {string} topic
   * @returns {Promise<{ id: string, emitter: EventEmitter }>}
   */
  async register(topic) {
    const id = newShortId('local-sub');
    const emitter = new EventEmitter();
    const bridgeSubId = await this.blender.subscribe(topic, (payload) => {
      emitter.emit('event', payload);
    });
    this.entries.set(id, { topic, emitter, bridgeSubId });
    return { id, emitter };
  }

  /** @param {string} id */
  async unregister(id) {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    try {
      await this.blender.unsubscribe(entry.bridgeSubId);
    } finally {
      entry.emitter.emit('close');
      entry.emitter.removeAllListeners();
    }
  }

  list() {
    return Array.from(this.entries.entries()).map(([id, e]) => ({ id, topic: e.topic }));
  }
}

let singleton = null;
/** @param {import('../blender-client.js').BlenderClient} blender */
export const getEventBus = (blender) => {
  if (!singleton) singleton = new EventBus(blender);
  return singleton;
};
export const resetEventBusForTests = () => {
  singleton = null;
};
