import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeLoginSchool, resolveLoginCandidates,
} from '../backend/src/utils/loginAccountResolution.ts';

const t = (school: string | null, id = school ?? 'none') => ({ id, role: 'teacher', school_code: school });
const s = (school: string | null, id = 'student') => ({ id, role: 'student', school_code: school });
const a = (id = 'admin') => ({ id, role: 'admin', school_code: null });

test('normalizeLoginSchool: trims strings, treats empty and non-strings as no school', () => {
  assert.equal(normalizeLoginSchool(' primary '), 'primary');
  for (const v of [undefined, null, '', '   ', 7, {}, [], true]) assert.equal(normalizeLoginSchool(v), null, String(v));
});

test('shared teacher username without a school is refused, never resolved by trying PINs', () => {
  assert.deepEqual(resolveLoginCandidates([t('primary'), t('secondary')], null), { kind: 'school_required' });
});

test('shared teacher username with a school keeps only that school\'s teacher', () => {
  const rows = [t('primary'), t('secondary')];
  assert.deepEqual(resolveLoginCandidates(rows, 'secondary'), { kind: 'candidates', candidates: [rows[1]] });
  assert.deepEqual(resolveLoginCandidates(rows, 'primary'), { kind: 'candidates', candidates: [rows[0]] });
});

test('a school that matches no teacher leaves no candidate (generic failure path)', () => {
  assert.deepEqual(resolveLoginCandidates([t('primary'), t('secondary')], 'other'), { kind: 'candidates', candidates: [] });
});

test('a unique teacher username: school optional when omitted, enforced when supplied', () => {
  const rows = [t('primary')];
  assert.deepEqual(resolveLoginCandidates(rows, null), { kind: 'candidates', candidates: rows });
  assert.deepEqual(resolveLoginCandidates(rows, 'primary'), { kind: 'candidates', candidates: rows });
  assert.deepEqual(resolveLoginCandidates(rows, 'secondary'), { kind: 'candidates', candidates: [] });
});

test('non-teacher accounts are never filtered by school', () => {
  const stu = [s('primary')];
  assert.deepEqual(resolveLoginCandidates(stu, null), { kind: 'candidates', candidates: stu });
  assert.deepEqual(resolveLoginCandidates(stu, 'secondary'), { kind: 'candidates', candidates: stu });
  const adm = [a()];
  assert.deepEqual(resolveLoginCandidates(adm, 'secondary'), { kind: 'candidates', candidates: adm });
});

test('teacher and non-teacher sharing a username stays ambiguous: no candidates are verified', () => {
  assert.deepEqual(resolveLoginCandidates([t('primary'), s('primary')], null), { kind: 'ambiguous' });
  assert.deepEqual(resolveLoginCandidates([t('primary'), s('primary')], 'primary'), { kind: 'ambiguous' });
  // The other school's teacher is dropped, but the student still collides with the selected teacher.
  assert.deepEqual(resolveLoginCandidates([t('primary'), t('secondary'), s('primary')], 'primary'), { kind: 'ambiguous' });
});

test('empty lookup yields no candidates', () => {
  assert.deepEqual(resolveLoginCandidates([], null), { kind: 'candidates', candidates: [] });
});
