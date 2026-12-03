import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAttendanceConflictStore, buildAttendanceConflictComparison,
  type AttendanceConflictRecord,
} from '../../mobile/src/offline/attendanceConflicts.ts';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    async getItem(key: string) { return values.get(key) ?? null; },
    async setItem(key: string, value: string) { values.set(key, value); },
    async removeItem(key: string) { values.delete(key); },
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
  assert.equal(await store.get(scope), null);
});
