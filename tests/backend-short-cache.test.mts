import assert from 'node:assert/strict';
import test from 'node:test';
import { shortCache } from '../backend/src/utils/shortCache.js';

test('reuses a value until it expires or is cleared', async () => {
  let loads = 0; let time = 0;
  const cache = shortCache(async () => ++loads, () => 100, () => time);
  assert.equal(await cache.get(), 1);
  assert.equal(await cache.get(), 1);
  time = 100; assert.equal(await cache.get(), 2);
  cache.clear(); assert.equal(await cache.get(), 3);
});

test('a read overtaken by clear() is not remembered', async () => {
  let loads = 0; let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  const cache = shortCache(async () => { const n = ++loads; if (n === 1) await gate; return n; }, () => 100);
  const first = cache.get();
  cache.clear(); release();
  assert.equal(await first, 1);
  assert.equal(await cache.get(), 2);
});

test('a zero lifetime turns caching off', async () => {
  let loads = 0;
  const cache = shortCache(async () => ++loads, () => 0);
  await cache.get();
  assert.equal(await cache.get(), 2);
});
