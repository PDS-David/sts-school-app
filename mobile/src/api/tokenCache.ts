// Keeps sign-in tokens in memory so that secure storage is not read on every
// request. All token writes and deletes must go through the same instance.
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export function createCachedStore(store: KeyValueStore): KeyValueStore {
  // A string is a known token, null is a deleted one, absent means "ask storage".
  const memory = new Map<string, string | null>();
  const versions = new Map<string, number>();
  // Every write or delete bumps the version, so an older operation that finishes
  // later cannot put its value back into memory.
  const bump = (key: string) => {
    const next = (versions.get(key) ?? 0) + 1;
    versions.set(key, next);
    return next;
  };

  return {
    async get(key) {
      const known = memory.get(key);
      if (known !== undefined) return known;
      const version = versions.get(key);
      const value = await store.get(key);
      // "Not found" is not remembered: the start-up migration may still add it.
      // A save that finished while we were reading is newer than what we read.
      if (value !== null && !memory.has(key) && versions.get(key) === version) memory.set(key, value);
      const newer = memory.get(key);
      return newer !== undefined ? newer : value;
    },
    async set(key, value) {
      const version = bump(key);
      memory.delete(key);
      await store.set(key, value);
      if (versions.get(key) === version) memory.set(key, value);
    },
    async remove(key) {
      bump(key);
      // Forget first: even if storage fails, this session must not reuse it.
      memory.set(key, null);
      await store.remove(key);
    },
  };
}
