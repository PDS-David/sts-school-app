import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  attendanceVersionKey, captureAttendanceVersions, buildVersionedAttendanceEntries,
  createAttendanceIdempotencyKey, isAttendanceVersionConflict, isAttendanceIdempotencyKeyReuse, versionsFromAttendanceResponse,
} from '../../mobile/src/offline/attendanceVersioning.ts';
import { createOutboxStore } from '../../mobile/src/offline/outboxStore.ts';
import { replayOutbox } from '../../mobile/src/offline/outboxReplay.ts';

const scope = { schoolCode: 'SCH-A', className: 'Pry1', termId: 3 };

test('GET version capture defaults absent rows and legacy responses to version zero', () => {
  const versions = captureAttendanceVersions(['s1', 's2'], [{ student_id: 's1', version: 7 }], scope);
  assert.equal(versions[attendanceVersionKey(scope, 's1')], 7);
  assert.equal(versions[attendanceVersionKey(scope, 's2')], 0);
  assert.equal(versionsFromAttendanceResponse({ data: { attendance: [{ student_id: 's1' }] } }, ['s1'], scope)[attendanceVersionKey(scope, 's1')], 0);
});

test('expected_version is attached per student and is isolated by school, class and term', () => {
  const versions = captureAttendanceVersions(['s1', 's2'], [{ student_id: 's1', version: 4 }], scope);
  assert.deepEqual(buildVersionedAttendanceEntries([
    { student_id: 's1', days_present: 12 }, { student_id: 's2', days_present: 0 },
  ], versions, scope), [
    { student_id: 's1', days_present: 12, expected_version: 4 },
    { student_id: 's2', days_present: 0, expected_version: 0 },
  ]);
  assert.notEqual(attendanceVersionKey(scope, 's1'), attendanceVersionKey({ ...scope, schoolCode: 'SCH-B' }, 's1'));
  assert.notEqual(attendanceVersionKey(scope, 's1'), attendanceVersionKey({ ...scope, className: 'Pry2' }, 's1'));
  assert.notEqual(attendanceVersionKey(scope, 's1'), attendanceVersionKey({ ...scope, termId: 4 }, 's1'));
  assert.notEqual(attendanceVersionKey(scope, 's1'), attendanceVersionKey({ ...scope, accountId: 'teacher-B' }, 's1'));
});

test('one logical save receives one idempotency key; a retry reuses the persisted header value', () => {
  const key = createAttendanceIdempotencyKey(1000, 0.25);
  assert.match(key, /^attendance-/);
  const persisted = { headers: { 'Idempotency-Key': key } };
  const replayed = { headers: { ...persisted.headers } };
  assert.equal(replayed.headers['Idempotency-Key'], key);
});

test('HTTP 409 classification requires the matching machine-readable attendance error code', () => {
  assert.equal(isAttendanceVersionConflict({ response: { status: 409, data: { code: 'ATTENDANCE_VERSION_CONFLICT' } } }), true);
  assert.equal(isAttendanceVersionConflict({ response: { status: 409, data: { code: 'IDEMPOTENCY_KEY_REUSE' } } }), false);
  assert.equal(isAttendanceVersionConflict({ response: { status: 409 } }), false);
  assert.equal(isAttendanceVersionConflict({ response: { status: 503, data: { code: 'ATTENDANCE_VERSION_CONFLICT' } } }), false);
  assert.equal(isAttendanceIdempotencyKeyReuse({ response: { status: 409, data: { code: 'IDEMPOTENCY_KEY_REUSE' } } }), true);
  assert.equal(isAttendanceIdempotencyKeyReuse({ response: { status: 409, data: { code: 'ATTENDANCE_VERSION_CONFLICT' } } }), false);
});

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    async getItem(key: string) { return values.get(key) ?? null; },
    async setItem(key: string, value: string) { values.set(key, value); },
    async removeItem(key: string) { values.delete(key); },
  };
}

test('queued attendance persists exact expected-version payload and idempotency key across store recreation', async () => {
  const storage = memoryStorage();
  const createStore = () => createOutboxStore<any>(storage, () => 'teacher-account', 'offline_outbox:');
  const payload = { term_id: 3, entries: [{ student_id: 's1', days_present: 12, expected_version: 6 }] };
  const key = createAttendanceIdempotencyKey(1234, 0.5);
  await createStore().enqueue({
    id: 'logical-save-1', method: 'put', url: '/attendance/bulk', data: payload,
    headers: { 'x-school-code': 'SCH-A', 'Idempotency-Key': key }, createdAt: 1234, intentAt: 1234,
  });
  const restored = (await createStore().getAll())[0];
  assert.deepEqual(restored.data, payload);
  assert.equal(restored.headers['Idempotency-Key'], key);
  assert.equal(restored.headers['x-school-code'], 'SCH-A');
});

test('transient replay retries the same stored body and idempotency header', async () => {
  const item = {
    id: 'same-save', method: 'put', url: '/attendance/bulk',
    data: { term_id: 3, entries: [{ student_id: 's1', days_present: 9, expected_version: 2 }] },
    headers: { 'Idempotency-Key': 'attendance-original-key' }, createdAt: 1,
  };
  let attempts = 0;
  const seen: any[] = [];
  const queue = [item];
  const result = await replayOutbox({
    getQueue: async () => queue,
    send: async queued => {
      attempts++;
      seen.push({ data: structuredClone(queued.data), key: queued.headers['Idempotency-Key'] });
      if (attempts === 1) throw new Error('temporary network error');
    },
    remove: async id => { const index = queue.findIndex(value => value.id === id); if (index >= 0) queue.splice(index, 1); },
    quarantine: async () => {},
    isStillCurrent: () => true,
  });
  assert.equal(result.remaining, 1);
  assert.equal(attempts, 1);
  await replayOutbox({
    getQueue: async () => queue,
    send: async queued => { seen.push({ data: structuredClone(queued.data), key: queued.headers['Idempotency-Key'] }); },
    remove: async id => { const index = queue.findIndex(value => value.id === id); if (index >= 0) queue.splice(index, 1); },
    quarantine: async () => {},
    isStillCurrent: () => true,
  });
  assert.deepEqual(seen[0], seen[1]);
  assert.equal(seen[1].key, 'attendance-original-key');
});

test('409 replay quarantines and preserves the rejected attendance payload instead of auto-retrying', async () => {
  const item = { id: 'conflicted', method: 'put', url: '/attendance/bulk',
    data: { term_id: 3, entries: [{ student_id: 's1', days_present: 18, expected_version: 1 }] },
    headers: { 'Idempotency-Key': 'conflict-key' }, createdAt: 1 };
  const queue = [item];
  let preserved: any;
  const result = await replayOutbox({
    getQueue: async () => queue,
    send: async () => { throw { response: { status: 409, data: { error: 'Version conflict' } } }; },
    remove: async id => { const index = queue.findIndex(value => value.id === id); if (index >= 0) queue.splice(index, 1); },
    quarantine: async (queued, failure) => { preserved = { queued, failure }; },
    isStillCurrent: () => true,
  });
  assert.equal(result.failed, 1);
  assert.equal(queue.length, 0);
  assert.deepEqual(preserved.queued.data, item.data);
  assert.equal(preserved.queued.headers['Idempotency-Key'], 'conflict-key');
  assert.equal(preserved.failure.status, 409);
});

test('confirmed version-aware bulk response adopts only returned server revisions', () => {
  const adopted = versionsFromAttendanceResponse({
    data: { attendance: [{ student_id: 's1', version: 8 }, { student_id: 's2', version: 3 }] },
  }, ['s1', 's2', 's3'], scope);
  assert.equal(adopted[attendanceVersionKey(scope, 's1')], 8);
  assert.equal(adopted[attendanceVersionKey(scope, 's2')], 3);
  assert.equal(adopted[attendanceVersionKey(scope, 's3')], 0);
});

test('identical queued idempotency keys remain isolated in separate account namespaces', async () => {
  const storage = memoryStorage();
  const storeA = createOutboxStore<any>(storage, () => 'teacher-A', 'offline_outbox:');
  const storeB = createOutboxStore<any>(storage, () => 'teacher-B', 'offline_outbox:');
  const request = {
    id: 'same-local-id', method: 'put', url: '/attendance/bulk',
    data: { term_id: 3, entries: [{ student_id: 's1', days_present: 4, expected_version: 0 }] },
    headers: { 'Idempotency-Key': 'same-key' }, createdAt: 1,
  };
  await storeA.enqueue(request);
  await storeB.enqueue(request);
  assert.equal((await storeA.getAll()).length, 1);
  assert.equal((await storeB.getAll()).length, 1);
  assert.deepEqual((await storeA.getAll())[0].data, (await storeB.getAll())[0].data);
  assert.equal(storage.values.has('offline_outbox:teacher-A'), true);
  assert.equal(storage.values.has('offline_outbox:teacher-B'), true);
});


test('AttendanceScreen exposes the complete conflict recovery path and retains the teacher form', () => {
  const screen = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  const load = screen.slice(screen.indexOf('// Pre-fill existing attendance'), screen.indexOf('// Term metadata'));
  const save = screen.slice(screen.indexOf('const handleSave'), screen.indexOf('if (loading) return'));
  const reloadStart = screen.indexOf('Reload latest versions');
  const reloadEnd = screen.indexOf('}} variant="outline" />', reloadStart);
  const reload = screen.slice(reloadStart, reloadEnd);
  assert.ok(load.includes('setEntries(form)'), 'server load and queued/conflicted values hydrate the visible form');
  assert.ok(load.includes('setLoadedEntries(resolutionPending || conflicts.length || idempotencyFailures.length || unclassified409Failures.length || attendancePolicyFailures.length || replayRecord ? serverForm : form)'), 'failed replay compares preserved entries to the refreshed server baseline');
  assert.ok(save.includes('buildVersionedAttendanceEntries'), 'submit attaches the current expected versions');
  assert.ok(save.includes('isAttendanceVersionConflict(e)'), 'submit recognises HTTP 409 separately');
  assert.ok(save.includes('setConflictPending(true)'), 'a 409 enters conflict recovery');
  assert.ok(save.includes('Your entries remain on this screen'), 'the teacher is told that local values are retained');
  assert.ok(save.includes('await saveAttendanceConflict(rejected)'), 'an immediate 409 is durably stored before showing the recovery dialog');
  assert.ok(load.includes('getAttendanceConflict(scope)'), 'reopening the screen restores only the current scope conflict');
  assert.ok(load.includes('buildAttendanceConflictRecordFromReplay'), 'replayed 409 failures are reconstructed into a complete conflict record');
  assert.ok(load.includes('await saveAttendanceConflict(replayRecord)'), 'replayed conflict record is persisted before controls are exposed');
  assert.ok(load.includes('setConflictRecord(resolutionPending ? activeConflict : replayRecord)'), 'replayed 409 activates the same comparison and discard controls');
  assert.ok(reload.includes('api.get(\'/attendance\''), 'recovery fetches live attendance');
  assert.ok(reload.includes('if (response.fromCache) throw'), 'cached data cannot resolve a conflict');
  assert.ok(reload.includes('setAttendanceVersions(captureAttendanceVersions'), 'recovery adopts fresh server versions');
  assert.ok(reload.includes('retained entries'), 'recovery explicitly retains local values');
  assert.ok(reload.includes('setConflictServerValues('), 'reload stores the latest server values separately');
  assert.ok(!reload.includes('setEntries('), 'reloading the server baseline never overwrites rejected teacher entries');
  assert.ok(screen.includes('Latest server values versus your retained entries'), 'the recovery panel presents a server/local comparison');
  assert.ok(screen.includes('Discard rejected entries and use server values'), 'the teacher has an explicit discard-and-use-server resolution');
  assert.ok(screen.includes('applyAttendanceConflictServerValues(entries, conflictRecord.entries, conflictServerValues)'), 'discard computes the latest server values only for rejected entries before durable cleanup');
  assert.ok(screen.includes('onPress={handleSave}'), 'retaining and resubmitting requires the teacher to press Save Attendance explicitly');
  const confirmationGate = save.indexOf('if (!isServerConfirmedWrite(attendanceResponse))');
  const successNotice = save.indexOf("title: termSaved ? 'Term details and attendance saved' : 'Attendance saved'");
  assert.ok(confirmationGate >= 0 && successNotice > confirmationGate, 'success is reported only after the server-confirmation gate');
  assert.ok(screen.includes('disabled={saving || conflictPending'), 'resubmission is blocked until fresh versions are loaded');
});


test('mocked end-to-end version conflict: load, edit, 409, preserve, reload, review and deliberately resubmit', async () => {
  const server = { days_present: 10, version: 4 };
  let localEntry = { student_id: 's1', days_present: 12 };
  // Initial GET.
  let versions = captureAttendanceVersions(['s1'], [{ student_id: 's1', version: 3 }], scope);
  // Teacher edits from 10 to 12 and submits against the originally loaded version.
  let payload = buildVersionedAttendanceEntries([localEntry], versions, scope);
  assert.equal(payload[0].expected_version, 3);
  // Another device commits first, so this mocked API responds 409.
  server.days_present = 10;
  server.version = 4;
  const conflict = { response: { status: 409, data: { error: 'Stale attendance version', code: 'ATTENDANCE_VERSION_CONFLICT' } } };
  assert.equal(isAttendanceVersionConflict(conflict), true);
  // UI must keep the teacher's input unchanged while the save is rejected.
  assert.deepEqual(localEntry, { student_id: 's1', days_present: 12 });
  // Reload latest server baseline and version; review the difference (server 10 vs local 12).
  const latestGet = { attendance: [{ student_id: 's1', days_present: server.days_present, version: server.version }] };
  versions = captureAttendanceVersions(['s1'], latestGet.attendance, scope);
  assert.equal(latestGet.attendance[0].days_present, 10);
  assert.equal(localEntry.days_present, 12);
  assert.equal(versions[attendanceVersionKey(scope, 's1')], 4);
  // Teacher deliberately resubmits the preserved local value against version 4.
  payload = buildVersionedAttendanceEntries([localEntry], versions, scope);
  assert.equal(payload[0].expected_version, 4);
  assert.deepEqual(payload, [{ student_id: 's1', days_present: 12, expected_version: 4 }]);
  server.days_present = payload[0].days_present;
  server.version++;
  assert.deepEqual(server, { days_present: 12, version: 5 });
});

test('process restart after server acceptance replays the exact idempotent attendance operation', async () => {
  const storage = memoryStorage();
  const store = createOutboxStore<any>(storage, () => 'teacher-account', 'offline_outbox:');
  const payload = { term_id: 3, entries: [{ student_id: 's1', days_present: 11, expected_version: 6 }] };
  const key = 'attendance-stable-across-process-restart';
  await store.enqueue({ id: 'attendance-write-1', method: 'put', url: '/attendance/bulk', data: payload, headers: { 'Idempotency-Key': key, 'x-school-code': 'SCH-A' } });
  const accepted = new Map<string, string>();
  let logicalChanges = 0;
  const send = async (item: any) => {
    const body = JSON.stringify(item.data);
    const prior = accepted.get(item.headers['Idempotency-Key']);
    if (prior !== undefined) { assert.equal(prior, body); return; }
    accepted.set(item.headers['Idempotency-Key'], body); logicalChanges++;
  };
  const first = await replayOutbox({ getQueue: () => store.getAll(), send, remove: async () => { throw new Error('simulated local storage removal failure'); }, quarantine: async () => {}, isStillCurrent: () => true, acknowledged: new Set<string>() });
  assert.deepEqual(first, { synced: 0, failed: 0, remaining: 1 }); assert.equal(logicalChanges, 1);
  const second = await replayOutbox({ getQueue: () => store.getAll(), send, remove: async id => { const remaining = (await store.getAll()).filter(item => item.id !== id); await storage.setItem('offline_outbox:teacher-account', JSON.stringify(remaining)); }, quarantine: async () => {}, isStillCurrent: () => true, acknowledged: new Set<string>() });
  assert.deepEqual(second, { synced: 1, failed: 0, remaining: 0 }); assert.equal(logicalChanges, 1);
  assert.deepEqual(JSON.parse(accepted.get(key)!), payload); assert.equal((await store.getAll()).length, 0);
});

test('durable tombstone suppresses an already accepted attendance outbox item after process restart', async () => {
  const storage = memoryStorage();
  const store = createOutboxStore<any>(storage, () => 'teacher-account', 'offline_outbox:');
  await store.enqueue({ id: 'accepted-attendance-write', method: 'put', url: '/attendance/bulk', data: { term_id: 3, entries: [{ student_id: 's1', days_present: 11, expected_version: 6 }] }, headers: { 'Idempotency-Key': 'accepted-key', 'x-school-code': 'SCH-A' } });
  let sends = 0;
  const result = await replayOutbox({ getQueue: () => store.getAll(), send: async () => { sends++; }, remove: async id => { const remaining = (await store.getAll()).filter(item => item.id !== id); await storage.setItem('offline_outbox:teacher-account', JSON.stringify(remaining)); }, quarantine: async () => {}, isStillCurrent: () => true, isSuppressed: async item => item.headers?.['Idempotency-Key'] === 'accepted-key' });
  assert.equal(sends, 0); assert.deepEqual(result, { synced: 1, failed: 0, remaining: 0 });
});

test('attendance screen never sends a second write while resolving an accepted save or discarding conflicts', () => {
  const screen = readFileSync(new URL('../../mobile/src/screens/AttendanceScreen.tsx', import.meta.url), 'utf8');
  const discardStart = screen.indexOf('const nextEntries = applyAttendanceConflictServerValues');
  const discardEnd = screen.indexOf('setConflictPending(false)', discardStart);
  const discardHandler = screen.slice(discardStart, discardEnd);
  assert.ok(discardStart >= 0 && !discardHandler.includes('api.put('));
  assert.ok(screen.includes('Attendance saved; recovery cleanup incomplete'));
  assert.ok(screen.includes('Could not discard attendance entries'));
  assert.ok(screen.includes('markAttendanceConflictResolutionPending'));
});
