import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAttendanceConflictStore, buildAttendanceConflictComparison, cleanupAttendanceConflictRecovery,
  markAttendanceConflictResolutionPending, isAttendanceFailedWriteResolutionPending, isAttendanceRequestResolutionPending,
  buildAttendanceConflictRecordFromReplay, applyAttendanceConflictServerValues,
  type AttendanceConflictRecord,
} from '../../mobile/src/offline/attendanceConflicts.ts';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    async getItem(key: string) { return values.get(key) ?? null; },
    async setItem(key: string, value: string) { values.set(key, value); },
    async removeItem(key: string) { values.delete(key); },
  async getAllKeys() { return [...values.keys()]; },
  };
}
const scope = { accountId: 'teacher-A', schoolCode: 'SCH-A', className: 'Pry1', termId: 3 };
const record: AttendanceConflictRecord = {
  ...scope, id: 'conflict-1', createdAt: 100,
  entries: [{ student_id: 'student-1', days_present: 12, expected_version: 4 }],
  idempotencyKey: 'attendance-original',
};

test('immediate 409 conflict survives screen/store recreation and preserves exact teacher payload', async () => {
  const storage = memoryStorage();
  await createAttendanceConflictStore(storage).save(record);
  const restored = await createAttendanceConflictStore(storage).get(scope);
  assert.deepEqual(restored, record);
});

test('replayed HTTP 409 reconstructs and persists a complete scoped conflict record', async () => {
  const storage = memoryStorage();
  const failed = [{
    id: 'failed-replay-1',
    headers: { 'Idempotency-Key': 'replayed-save-key' },
  }];
  const replayedEntries = [{ student_id: 'student-1', days_present: 12, expected_version: 4 }];
  const recovered = buildAttendanceConflictRecordFromReplay(scope, failed, replayedEntries, 200);
  assert.deepEqual(recovered, {
    ...scope,
    id: 'attendance-replay-conflict-failed-replay-1',
    createdAt: 200,
    entries: replayedEntries,
    idempotencyKey: 'replayed-save-key',
  });
  await createAttendanceConflictStore(storage).save(recovered!);
  const reopened = await createAttendanceConflictStore(storage).get(scope);
  assert.deepEqual(reopened, recovered);
  assert.equal(reopened?.entries[0].days_present, 12);
});

test('reopening a replayed 409 retains rejected teacher entries for comparison', async () => {
  const storage = memoryStorage();
  const recovered = buildAttendanceConflictRecordFromReplay(scope, [{
    id: 'failed-replay-2', headers: { 'Idempotency-Key': 'retry-key' },
  }], [{ student_id: 'student-1', days_present: 17, expected_version: 2 }], 300);
  await createAttendanceConflictStore(storage).save(recovered!);
  const reopened = await createAttendanceConflictStore(storage).get(scope);
  const comparison = buildAttendanceConflictComparison(reopened!.entries, [
    { student_id: 'student-1', days_present: 14 },
  ]);
  assert.equal(reopened!.entries[0].days_present, 17);
  assert.deepEqual(comparison[0], {
    student_id: 'student-1', serverValue: '14', teacherValue: '17', differs: true,
  });
});

test('explicit discard replaces only rejected entries with the latest server values', () => {
  const current = { 'student-1': '17', 'student-2': '8' };
  const discarded = applyAttendanceConflictServerValues(current, [
    { student_id: 'student-1', days_present: 17, expected_version: 2 },
  ], { 'student-1': '14' });
  assert.deepEqual(discarded, { 'student-1': '14', 'student-2': '8' });
  assert.deepEqual(current, { 'student-1': '17', 'student-2': '8' });
});

test('explicit discard maps a missing server row to the canonical blank value', () => {
  const current = { 'student-1': '17', 'student-2': '8' };
  const discarded = applyAttendanceConflictServerValues(current, [
    { student_id: 'student-1', days_present: 17, expected_version: 2 },
    { student_id: 'student-2', days_present: 8, expected_version: 1 },
  ], { 'student-1': '14' });
  assert.deepEqual(discarded, { 'student-1': '14', 'student-2': '' });
  assert.deepEqual(current, { 'student-1': '17', 'student-2': '8' });
});

test('failed failed-write cleanup stops discard before removing the durable conflict record', async () => {
  const storage = memoryStorage();
  const store = createAttendanceConflictStore(storage);
  await store.save(record);
  let conflictRemovalAttempted = false;
  await assert.rejects(cleanupAttendanceConflictRecovery(
    ['failed-1'],
    async () => { throw new Error('storage unavailable'); },
    async () => { conflictRemovalAttempted = true; await store.remove(scope); },
  ), /storage unavailable/);
  assert.equal(conflictRemovalAttempted, false);
  assert.deepEqual(await store.get(scope), record);
});

test('confirmed server save with failed local cleanup retains the conflict record across store recreation', async () => {
  const storage = memoryStorage();
  const store = createAttendanceConflictStore(storage);
  await store.save(record);
  let serverAccepted = false;
  let failedWriteRemoved = false;
  // Model a successful server response followed by a local durable-cleanup failure.
  serverAccepted = true;
  await assert.rejects(cleanupAttendanceConflictRecovery(
    ['failed-1'],
    async () => { failedWriteRemoved = true; },
    async () => { throw new Error('conflict record removal failed'); },
  ), /conflict record removal failed/);
  assert.equal(serverAccepted, true);
  assert.equal(failedWriteRemoved, true);
  const reopenedStore = createAttendanceConflictStore(storage);
  assert.deepEqual(await reopenedStore.get(scope), record, 'restart can restore the lock/recovery record instead of resubmitting');
});

test('conflict records are isolated by account, school, class and term', async () => {
  const storage = memoryStorage();
  const store = createAttendanceConflictStore(storage);
  await store.save(record);
  assert.equal(await store.get({ ...scope, accountId: 'teacher-B' }), null);
  assert.equal(await store.get({ ...scope, schoolCode: 'SCH-B' }), null);
  assert.equal(await store.get({ ...scope, className: 'Pry2' }), null);
  assert.equal(await store.get({ ...scope, termId: 4 }), null);
  assert.deepEqual(await store.get(scope), record);
});

test('reload comparison exposes server and teacher values without mutating the rejected entry', () => {
  const before = structuredClone(record.entries);
  const comparison = buildAttendanceConflictComparison(record.entries, [
    { student_id: 'student-1', days_present: 10 },
  ]);
  assert.deepEqual(comparison, [{
    student_id: 'student-1', serverValue: '10', teacherValue: '12', differs: true,
  }]);
  assert.deepEqual(record.entries, before);
});

test('explicit discard removes only the selected scope conflict', async () => {
  const storage = memoryStorage();
  const store = createAttendanceConflictStore(storage);
  await store.save(record);
  await store.save({ ...record, accountId: 'teacher-B', id: 'conflict-B' });
  await store.remove(scope);
  assert.equal(await store.get(scope), null);
  assert.equal((await store.get({ ...scope, accountId: 'teacher-B' }))?.id, 'conflict-B');
});

test('corrupt or mismatched persisted conflict data is never surfaced', async () => {
  const storage = memoryStorage();
  const store = createAttendanceConflictStore(storage);
  await store.save(record);
  const key = [...storage.values.keys()][0];
  storage.values.set(key, JSON.stringify({ ...record, accountId: 'teacher-B' }));
  await assert.rejects(store.get(scope), /invalid or belongs to a different scope/);
});

test('discard restores a blank baseline for a rejected student with no server row', () => {
  const current = { 'student-1': '17', 'student-2': '8', 'student-3': '6' };
  const discarded = applyAttendanceConflictServerValues(current, [
    { student_id: 'student-1', days_present: 17, expected_version: 2 },
    { student_id: 'student-2', days_present: 8, expected_version: 1 },
  ], { 'student-1': '14' });
  assert.deepEqual(discarded, { 'student-1': '14', 'student-2': '', 'student-3': '6' });
  assert.deepEqual(current, { 'student-1': '17', 'student-2': '8', 'student-3': '6' });
});

test('server-accepted tombstone survives restart and suppresses only exact failed writes and idempotency keys', async () => {
  const storage = memoryStorage();
  const firstStore = createAttendanceConflictStore(storage);
  const tombstone = markAttendanceConflictResolutionPending(record, ['failed-1', 'failed-2'], 'attendance-accepted-key', 500);
  await firstStore.save(tombstone);
  const reopened = await createAttendanceConflictStore(storage).get(scope);
  assert.equal(reopened?.resolution?.status, 'server_accepted_cleanup_pending');
  assert.deepEqual(reopened?.resolution?.failedWriteIds, ['failed-1', 'failed-2']);
  assert.equal(await isAttendanceFailedWriteResolutionPending('teacher-A', 'failed-1'), true);
  assert.equal(await isAttendanceRequestResolutionPending('teacher-A', 'attendance-accepted-key'), true);
  assert.equal(await isAttendanceFailedWriteResolutionPending('teacher-B', 'failed-1'), false);
  assert.equal(await isAttendanceRequestResolutionPending('teacher-A', 'later-new-save-key'), false);
});

test('tombstone cleanup can be retried after a partial local storage failure', async () => {
  const storage = memoryStorage();
  const store = createAttendanceConflictStore(storage);
  await store.save(markAttendanceConflictResolutionPending(record, ['failed-1'], 'accepted-key', 600));
  let fail = true;
  await assert.rejects(cleanupAttendanceConflictRecovery(['failed-1'], async () => { if (fail) throw new Error('storage unavailable'); }, async () => store.remove(scope)), /storage unavailable/);
  assert.equal((await store.get(scope))?.resolution?.status, 'server_accepted_cleanup_pending');
  fail = false;
  await cleanupAttendanceConflictRecovery(['failed-1'], async () => {}, async () => store.remove(scope));
  assert.equal(await store.get(scope), null);
});

test('unknown or malformed tombstone versions fail closed', async () => {
  const storage = memoryStorage();
  const store = createAttendanceConflictStore(storage);
  await store.save(record);
  const key = [...storage.values.keys()][0];
  storage.values.set(key, JSON.stringify({ ...record, resolution: { version: 2, status: 'server_accepted_cleanup_pending', resolvedAt: 1, failedWriteIds: [], idempotencyKeys: ['x'] } }));
  await assert.rejects(store.get(scope), /invalid or belongs to a different scope/);
  await assert.rejects(isAttendanceRequestResolutionPending('teacher-A', 'x'), /invalid/);
});
