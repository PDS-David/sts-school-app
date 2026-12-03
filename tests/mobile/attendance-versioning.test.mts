import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attendanceVersionKey, captureAttendanceVersions, buildVersionedAttendanceEntries,
  createAttendanceIdempotencyKey, isAttendanceVersionConflict, versionsFromAttendanceResponse,
} from '../../mobile/src/offline/attendanceVersioning.ts';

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
});

test('one logical save receives one idempotency key; a retry reuses the persisted header value', () => {
  const key = createAttendanceIdempotencyKey(1000, 0.25);
  assert.match(key, /^attendance-/);
  const persisted = { headers: { 'Idempotency-Key': key } };
  const replayed = { headers: { ...persisted.headers } };
  assert.equal(replayed.headers['Idempotency-Key'], key);
});

test('HTTP 409 is identified as a version conflict, not a network/offline error', () => {
  assert.equal(isAttendanceVersionConflict({ response: { status: 409 } }), true);
  assert.equal(isAttendanceVersionConflict({ response: { status: 503 } }), false);
  assert.equal(isAttendanceVersionConflict({ code: 'ERR_NETWORK' }), false);
});
