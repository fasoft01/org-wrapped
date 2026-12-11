import "server-only";

interface Entry<T> {
  value: Promise<T>;
  expires: number;
}

const MAX_ENTRIES = 500;
const store = new Map<string, Entry<unknown>>();

/**
 * A small in-memory cache with request de-duplication. Wraps take dozens of
 * GitHub calls, so a second visit within the TTL is instant and two people
 * opening the same wrap at once share one fetch.
 *
 * Keys always start with the viewer's login: what a wrap contains depends on
 * which private repositories the viewer can see, so results are never shared
 * between viewers. Nothing is written to disk.
 */
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > now) return hit.value;

  const value = load();
  store.set(key, { value, expires: now + ttlMs });
  value.catch(() => store.delete(key));

  if (store.size > MAX_ENTRIES) {
    for (const [k, entry] of store) {
      if (entry.expires <= now || store.size > MAX_ENTRIES) store.delete(k);
      if (store.size <= MAX_ENTRIES) break;
    }
  }
  return value;
}
