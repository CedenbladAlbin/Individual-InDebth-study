import { error } from '@sveltejs/kit';

/**
 * Fixed-window rate limiting kept in memory.
 * Good for a single server process; with several instances behind a load balancer,
 * move the counters to a shared store (e.g. Redis or a MongoDB collection).
 */

/** @type {Map<string, { count: number, resetAt: number }>} */
const buckets = new Map();

// Drop expired buckets now and then so the map can't grow forever
setInterval(() => {
  const now = Date.now();
  for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);
}, 60_000).unref?.();

/**
 * Count one hit for `key`; fail the request with 429 once `limit` is passed within `windowMs`.
 * @param {string} key
 * @param {number} limit
 * @param {number} windowMs
 */
export function hit(key, limit, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  if (b.count > limit) {
    const minutes = Math.ceil((b.resetAt - now) / 60_000);
    error(429, `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
  }
}

/**
 * Forget a key, e.g. after a successful login
 * @param {string} key
 */
export function reset(key) {
  buckets.delete(key);
}

/**
 * The client's IP address (adapter-node honours ADDRESS_HEADER / XFF_DEPTH behind a proxy)
 * @param {{ getClientAddress: () => string }} event
 */
export function clientIp(event) {
  try {
    return event.getClientAddress();
  } catch {
    return 'unknown';
  }
}

export const MINUTE = 60_000;
