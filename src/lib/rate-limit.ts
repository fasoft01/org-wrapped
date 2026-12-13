/**
 * A small in-memory sliding-window limiter. Public username lookups all run on
 * one server token, so one visitor (or a burst of them) must not use up its
 * GitHub allowance for everyone. Per instance and lost on restart, which is
 * fine for this purpose.
 */
const hits = new Map<string, number[]>();
const MAX_KEYS = 5000;

export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) {
    for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return true;
}

/** For tests. */
export function resetRateLimits() {
  hits.clear();
}
