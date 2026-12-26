import assert from 'node:assert/strict';
import test from 'node:test';
import { createTokenRefresher } from '../../mobile/src/api/tokenRefresh.js';

function setup() {
  const store = { access: 'a0' as string | null, refresh: 'r0' as string | null };
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const refresh = createTokenRefresher({
    getAccessToken: async () => store.access,
    getRefreshToken: async () => store.refresh,
    requestRefresh: async () => { calls += 1; await gate; return { access_token: `a${calls}`, refresh_token: `r${calls}` }; },
    saveAccessToken: async t => { store.access = t; },
    saveRefreshToken: async t => { store.refresh = t; },
  });
  return { store, refresh, release, calls: () => calls };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('five requests expiring together cause one renewal', async () => {
  const t = setup();
  const all = Promise.all([1, 2, 3, 4, 5].map(() => t.refresh('a0')));
  await tick(); t.release();
  assert.deepEqual(await all, ['a1', 'a1', 'a1', 'a1', 'a1']);
  assert.equal(t.calls(), 1);
  assert.equal(t.store.refresh, 'r1');
});

test('a late 401 reuses the renewed token', async () => {
  const t = setup(); t.release();
  await t.refresh('a0');
  assert.equal(await t.refresh('a0'), 'a1');
  assert.equal(t.calls(), 1);
});

test('signing out during a renewal does not restore the session', async () => {
  const t = setup();
  const pending = t.refresh('a0');
  await tick(); t.store.access = null; t.store.refresh = null; t.release();
  await assert.rejects(pending, /Session changed/);
  assert.equal(t.store.access, null);
});

test('no refresh token is reported as such', async () => {
  const t = setup(); t.store.refresh = null;
  await assert.rejects(t.refresh('a0'), (e: any) => e.__noRefreshToken === true);
});
