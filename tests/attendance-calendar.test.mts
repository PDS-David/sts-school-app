import test from 'node:test';
import assert from 'node:assert/strict';
import { isIsoCalendarDate, normalizeDatabaseCalendarDate, validateAttendanceCalendar } from '../backend/src/utils/attendanceCalendar.js';
test('attendance calendar requires approved term dates', () => {
  const result = validateAttendanceCalendar({ open_days: ['2026-09-01'], holidays: [] }, null, null);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /approved term start and end dates/);
});
test('calendar accepts explicit open days and holidays without assuming weekdays', () => {
  const result = validateAttendanceCalendar({ open_days: ['2026-09-01', '2026-09-03'], holidays: ['2026-09-02'] }, '2026-09-01', '2026-09-30');
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.days.map(x => x.day_type), ['open', 'holiday', 'open']);
});
test('calendar rejects impossible, duplicate and out-of-term dates', () => {
  assert.equal(isIsoCalendarDate('2026-02-29'), false);
  assert.equal(validateAttendanceCalendar({ open_days: ['2026-09-01'], holidays: ['2026-09-01'] }, '2026-09-01', '2026-09-30').ok, false);
  assert.equal(validateAttendanceCalendar({ open_days: ['2026-10-01'], holidays: [] }, '2026-09-01', '2026-09-30').ok, false);
});

test('database DATE values normalize whether returned as strings or Date objects', () => {
  assert.equal(normalizeDatabaseCalendarDate('2026-12-01'), '2026-12-01');
  assert.equal(normalizeDatabaseCalendarDate(new Date('2026-12-01T00:00:00.000Z')), '2026-12-01');
  assert.equal(normalizeDatabaseCalendarDate(null), null);
});
