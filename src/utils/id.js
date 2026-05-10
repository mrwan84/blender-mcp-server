import { randomUUID } from 'node:crypto';

/** Generate a UUID v4 — used as request correlation IDs over the bridge. */
export const newRequestId = () => randomUUID();

/** Short ID suitable for human-visible identifiers (subscriptions, log scopes). */
export const newShortId = (prefix) => {
  const slug = randomUUID().slice(0, 8);
  return prefix ? `${prefix}-${slug}` : slug;
};
