import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTermDate, validateTermDateOrder } from '../backend/src/utils/termDates.js';

test('term dates accept calendar dates and compatible ISO date-time values', () => {
  assert.deepEqual(normalizeTermDate('2026-09-01', 'start_date'), { ok: true, value: '2026-09-01' });
  assert.deepEqual(normalizeTermDate('2027-01-05T00:00:00.000Z', 'start_date'), { ok: true, value: '2027-01-05' });
  assert.deepEqual(normalizeTermDate('', 'end_date'), { ok: true, value: null });
  assert.deepEqual(normalizeTermDate(null, 'end_date'), { ok: true, value: null });
});

test('term dates reject malformed and impossible calendar dates', () => {
  for (const value of ['not-a-date', '2026/09/01', '2026-2-01', '2026-02-30', '2025-02-29', '2026-13-01', '2026-01-01T25:00:00Z']) {
    const result = normalizeTermDate(value, 'start_date');
    assert.equal(result.ok, false, `reject ${value}`);
    if (!result.ok) assert.match(result.error, /start_date/);
  }
});

test('term date ranges reject an end date earlier than the start date', () => {
  assert.equal(validateTermDateOrder('2026-09-01', '2026-12-18'), null);
  assert.equal(validateTermDateOrder('2026-12-18', '2026-09-01'), 'end_date must be on or after start_date.');
  assert.equal(validateTermDateOrder(null, '2026-09-01'), null);
});
