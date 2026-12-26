import assert from 'node:assert/strict';
import test from 'node:test';
import { createCachedStore } from '../../mobile/src/api/tokenCache';

function fakeStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const calls = { get: 0, failRemove: false, hold: null as Promise<void> | null };
  return {
    data, calls,
    async get(key: string) { calls.get++; const value = data.get(key) ?? null; await calls.hold; return value; },
    async set(key: string, value: string) { await calls.hold; data.set(key, value); },
    async remove(key: string) { if (calls.failRemove) throw new Error('keystore'); data.delete(key); },
  };
}
function gate() { let open!: () => void; const wait = new Promise<void>((r) => { open = r; }); return { wait, open }; }

test('many reads cost one storage read', async () => {
  const store = fakeStore({ t: 'old' });
  const cached = createCachedStore(store);
  for (let i = 0; i < 20; i++) assert.equal(await cached.get('t'), 'old');
  assert.equal(store.calls.get, 1);
});

test('a new token replaces the remembered one (account switch or refresh)', async () => {
  const cached = createCachedStore(fakeStore({ t: 'old' }));
  await cached.get('t');
  await cached.set('t', 'new');
  assert.equal(await cached.get('t'), 'new');
});

test('a signed-out token is never returned, even if storage fails to delete it', async () => {
  const store = fakeStore({ t: 'old' });
  const cached = createCachedStore(store);
  await cached.get('t');
  store.calls.failRemove = true;
  await assert.rejects(cached.remove('t'));
  assert.equal(await cached.get('t'), null);
});

test('a slow read that started before sign-out does not bring the token back', async () => {
  const store = fakeStore({ t: 'old' });
  const cached = createCachedStore(store);
  const slow = gate(); store.calls.hold = slow.wait;
  const reading = cached.get('t');
  await cached.remove('t');
  slow.open();
  assert.equal(await reading, null);
  assert.equal(await cached.get('t'), null);
});

test('a slow save that finishes after sign-out does not bring the token back', async () => {
  const store = fakeStore();
  const cached = createCachedStore(store);
  const slow = gate(); store.calls.hold = slow.wait;
  const saving = cached.set('t', 'late');
  await cached.remove('t');
  slow.open();
  await saving;
  assert.equal(await cached.get('t'), null);
});

test('a missing token is looked up again, so a later migration is seen', async () => {
  const store = fakeStore();
  const cached = createCachedStore(store);
  assert.equal(await cached.get('t'), null);
  store.data.set('t', 'migrated');
  assert.equal(await cached.get('t'), 'migrated');
});

test('a read that started during a save cannot replace the newly saved token', async () => {
  let stored = 'old';
  const read = gate();
  const write = gate();
  const cached = createCachedStore({
    async get() { const value = stored; await read.wait; return value; },
    async set(_key, value) { await write.wait; stored = value; },
    async remove() {},
  });
  const saving = cached.set('t', 'new');
  const reading = cached.get('t'); // sees the old value, finishes after the save
  write.open(); await saving;
  read.open();
  assert.equal(await reading, 'new');
  assert.equal(await cached.get('t'), 'new');
});
