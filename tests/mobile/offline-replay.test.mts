import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldEnqueueOfflineWrite, isAccountSwitchCancellation } from '../../mobile/src/offline/replayPolicy.ts';
import { createSerialQueue } from '../../mobile/src/offline/serialQueue.ts';
import { createOutboxStore } from '../../mobile/src/offline/outboxStore.ts';
import { isRestorableUser } from '../../mobile/src/api/authSession.ts';
import { shouldQuarantineOutboxFailure } from '../../mobile/src/offline/outboxFailurePolicy.ts';
import { shouldStopOutboxFlush } from '../../mobile/src/offline/outboxFlushPolicy.ts';
import { buildOfflineCacheUrl } from '../../mobile/src/api/offlineCacheScope.ts';
import { getMaterialDownloadTarget, isSafeMaterialUrl } from '../../mobile/src/utils/materialDownload.ts';

test('offline GET cache keys are isolated by selected school and query parameters', () => {
  const primary = buildOfflineCacheUrl('/students', { school_code: 'primary' }, 'primary');
  const secondary = buildOfflineCacheUrl('/students', { school_code: 'secondary' }, 'secondary');
  const unselected = buildOfflineCacheUrl('/students', undefined, undefined);
  assert.notEqual(primary, secondary);
  assert.notEqual(primary, unselected);
  assert.ok(primary.includes('__school_scope=primary'));
  assert.ok(secondary.includes('__school_scope=secondary'));
});

test('normal failed writes remain eligible for offline queueing', () => {
  assert.equal(shouldEnqueueOfflineWrite({}), true);
});

test('outbox replay failures are not enqueued as replacement writes', () => {
  assert.equal(shouldEnqueueOfflineWrite({ _skipOfflineQueue: true }), false);
});

test('requests without config remain eligible for offline queueing', () => {
  assert.equal(shouldEnqueueOfflineWrite(undefined), true);
});


test('concurrent outbox mutations execute in FIFO order', async () => {
  const run = createSerialQueue();
  const order: string[] = [];
  await Promise.all([
    run(async () => { await new Promise(resolve => setTimeout(resolve, 10)); order.push('first'); }),
    run(async () => { order.push('second'); }),
    run(async () => { order.push('third'); }),
  ]);
  assert.deepEqual(order, ['first', 'second', 'third']);
});

test('a failed outbox mutation does not block later mutations', async () => {
  const run = createSerialQueue();
  await assert.rejects(run(async () => { throw new Error('storage failure'); }), /storage failure/);
  const result = await run(async () => 'next operation completed');
  assert.equal(result, 'next operation completed');
});

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    async getItem(key: string) { return values.get(key) ?? null; },
    async setItem(key: string, value: string) { values.set(key, value); },
  };
}

test('queued offline writes retain the selected school for safe replay after a switch', async () => {
  const storage = memoryStorage();
  const outbox = createOutboxStore<{ id: string; headers?: Record<string, string> }>(
    storage, () => 'admin-user', 'offline_outbox:',
  );
  await outbox.enqueue({
    id: 'attendance-primary',
    headers: { 'x-school-code': 'primary' },
  });
  const [queued] = await outbox.getAll();
  assert.deepEqual(queued.headers, { 'x-school-code': 'primary' });
});

test('outbox writes reject when durable storage fails', async () => {
  const storage = memoryStorage();
  const outbox = createOutboxStore<{ id: string }>(
    { ...storage, async setItem() { throw new Error('disk unavailable'); } },
    () => 'student-a',
  );
  await assert.rejects(outbox.enqueue({ id: 'pending-1' }), /disk unavailable/);
});

test('outbox rejects corrupt persisted data instead of overwriting queued work', async () => {
  const storage = memoryStorage();
  storage.values.set('offline_outbox:student-a', '{broken');
  const outbox = createOutboxStore<{ id: string }>(storage, () => 'student-a');
  await assert.rejects(outbox.enqueue({ id: 'new-write' }));
  assert.equal(storage.values.get('offline_outbox:student-a'), '{broken');
});

test('queued mutations retain the account namespace captured before waiting', async () => {
  const storage = memoryStorage();
  let namespace = 'student-a';
  let releaseFirstWrite!: () => void;
  let firstWriteStarted!: () => void;
  const started = new Promise<void>(resolve => { firstWriteStarted = resolve; });
  const release = new Promise<void>(resolve => { releaseFirstWrite = resolve; });
  const delayedStorage = {
    async getItem(key: string) { return storage.getItem(key); },
    async setItem(key: string, value: string) {
      if (key === 'offline_outbox:student-a' && !storage.values.has(key)) {
        firstWriteStarted();
        await release;
      }
      await storage.setItem(key, value);
    },
  };
  const outbox = createOutboxStore<{ id: string }>(delayedStorage, () => namespace);
  const first = outbox.enqueue({ id: 'first' });
  await started;
  const second = outbox.enqueue({ id: 'second' });
  namespace = 'student-b';
  releaseFirstWrite();
  await Promise.all([first, second]);
  assert.deepEqual(JSON.parse(storage.values.get('offline_outbox:student-a')!), [
    { id: 'first' }, { id: 'second' },
  ]);
  assert.deepEqual(await outbox.getAll(), []);
});

test('persisted session accepts only known roles and a non-empty user ID', () => {
  assert.equal(isRestorableUser({ id: 'user-1', username: 'student', school_code: null, role: 'student' }), true);
  assert.equal(isRestorableUser({ id: 'user-2', username: 'parent', school_code: 'SCH1', role: 'parent' }), true);
  assert.equal(isRestorableUser({ id: 'user-3', username: 'teacher', school_code: 'SCH1', role: 'teacher' }), true);
  assert.equal(isRestorableUser({ id: 'user-4', username: 'admin', school_code: null, role: 'admin' }), true);
  assert.equal(isRestorableUser({ id: 'user-5', username: 'finance', school_code: null, role: 'finance_admin' }), true);
  assert.equal(isRestorableUser({ id: '', username: 'student', school_code: null, role: 'student' }), false);
  assert.equal(isRestorableUser({ id: 'user-6', username: 'unknown', school_code: null, role: 'unknown' }), false);
  assert.equal(isRestorableUser({ id: 'user-7', role: 'student' }), false);
  assert.equal(isRestorableUser(null), false);
  assert.equal(isRestorableUser('not-json-object'), false);
});

test('outbox keeps 401 (re-authentication) and transient failures queued', () => {
  assert.equal(shouldQuarantineOutboxFailure(401), false);
  assert.equal(shouldQuarantineOutboxFailure(408), false);
  assert.equal(shouldQuarantineOutboxFailure(429), false);
  assert.equal(shouldQuarantineOutboxFailure(undefined), false);
  assert.equal(shouldQuarantineOutboxFailure(500), false);
});

test('permanent client errors are moved to the visible failed list (never silently discarded or retried forever)', () => {
  for (const status of [400, 403, 404, 409, 422]) assert.equal(shouldQuarantineOutboxFailure(status), true);
});

test('material downloads accept HTTPS and generate safe local filenames', () => {
  const target = getMaterialDownloadTarget(
    'https://cdn.example.com/files/lesson-notes.pdf?download=1',
    '../../Lesson Notes',
    'pdf',
  );
  assert.deepEqual(target, {
    url: 'https://cdn.example.com/files/lesson-notes.pdf?download=1',
    fileName: 'Lesson_Notes.pdf',
    mimeType: 'application/pdf',
    maxBytes: 25 * 1024 * 1024,
  });
});

test('material downloads reject insecure and non-web URL schemes', () => {
  assert.equal(getMaterialDownloadTarget('http://example.test/a.pdf', 'Notes', 'pdf'), null);
  assert.equal(getMaterialDownloadTarget('file:///etc/passwd', 'Notes', 'pdf'), null);
  assert.equal(getMaterialDownloadTarget('javascript:alert(1)', 'Notes', 'pdf'), null);
  assert.equal(getMaterialDownloadTarget('', 'Notes', 'pdf'), null);
});

test('material links require a valid HTTPS URL', () => {
  assert.equal(isSafeMaterialUrl('https://school.example.com/material.pdf'), true);
  assert.equal(isSafeMaterialUrl('https://school.example.com:8443/files/material.pdf'), false);
  assert.equal(isSafeMaterialUrl('http://school.example.com/material.pdf'), false);
  assert.equal(isSafeMaterialUrl('https://school.example/material.pdf'), false);
  assert.equal(isSafeMaterialUrl('https://cdn.example.test/files/material.pdf'), false);
  assert.equal(isSafeMaterialUrl('https://'), false);
  assert.equal(isSafeMaterialUrl('https://school.example/a b.pdf'), false);
  assert.equal(isSafeMaterialUrl('javascript:alert(1)'), false);
});

test('outbox replay stops after an expired session response', () => {
  assert.equal(shouldStopOutboxFlush(401), true);
  assert.equal(shouldStopOutboxFlush(403), false);
  assert.equal(shouldStopOutboxFlush(409), false);
  assert.equal(shouldStopOutboxFlush(undefined), false);
});

test('outbox validates queued request records before replay', async () => {
  const storage = memoryStorage();
  storage.values.set('offline_outbox:student-a', JSON.stringify([{ id: 'missing-method' }]));
  const outbox = createOutboxStore<{ id: string }>(
    storage,
    () => 'student-a',
    'offline_outbox:',
    (value): value is { id: string } => !!value && typeof value === 'object'
      && typeof (value as { id?: unknown }).id === 'string'
      && typeof (value as { method?: unknown }).method === 'string',
  );
  await assert.rejects(outbox.getAll(), /invalid data/);
  assert.equal(JSON.parse(storage.values.get('offline_outbox:student-a')!).length, 1);
});

test('account-switch cancellations are not treated as offline failures', () => {
  assert.equal(isAccountSwitchCancellation({ code: 'ERR_CANCELED' }), true);
  assert.equal(isAccountSwitchCancellation({ code: 'ECONNABORTED' }), false);
  assert.equal(isAccountSwitchCancellation(undefined), false);
});
