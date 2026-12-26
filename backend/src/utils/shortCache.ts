/**
 * Remember one slowly changing value for a short time. `clear()` drops it, and a read that
 * was already running when `clear()` was called is not remembered.
 */
export function shortCache<T>(load: () => Promise<T>, ttlMs: () => number, now: () => number = Date.now) {
  let cached: { value: T; expires: number } | null = null;
  let generation = 0;
  return {
    async get(): Promise<T> {
      if (cached && now() < cached.expires) return cached.value;
      const started = generation;
      const value = await load();
      const ttl = ttlMs();
      if (ttl > 0 && started === generation) cached = { value, expires: now() + ttl };
      return value;
    },
    clear() {
      generation += 1;
      cached = null;
    },
  };
}
