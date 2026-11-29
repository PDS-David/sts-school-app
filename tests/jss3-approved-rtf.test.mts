// Approved RTF conversion registry (pure logic; no database, no source files).
// Run: cd backend && node --import tsx --test ../tests/jss3-approved-rtf.test.mts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_RTF_CONVERSIONS, findApprovedRtfConversion, verifyApprovedConversionRows, weekNumber, type ParsedRowLike,
} from '../backend/src/db/approvedRtfConversions.ts';

const RTF_SHA = '23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8';
const entry = APPROVED_RTF_CONVERSIONS[0];
const good = (): ParsedRowLike[] => entry.rows.map(r => ({
  className: 'JSS 3', subjectName: 'Music', termLabel: '1st Term', weekLabel: `WEEK ${r.week}`, title: r.title,
}));

test('registry holds one proposed Music route, inactive pending owner approval', () => {
  assert.equal(APPROVED_RTF_CONVERSIONS.length, 1);
  assert.equal(entry.ownerApproved, false);
  assert.match(entry.approval, /PENDING/);
  assert.deepEqual(entry.rows.map(r => r.week), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(new Set(entry.rows.map(r => r.title.toLowerCase())).size, 8);
});

test('registry never registers the repository DOCX hash or any converted-DOCX hash', () => {
  const dump = JSON.stringify(APPROVED_RTF_CONVERSIONS);
  assert.ok(!dump.includes('2556cd70'));
  assert.equal((dump.match(/[0-9a-f]{64}/g) ?? []).length, 1);
});

test('does not release the proposed route until explicit owner approval is recorded', () => {
  assert.equal(findApprovedRtfConversion(RTF_SHA, 'JSS3 Alpha term music Enote.rtf'), null);
  assert.equal(findApprovedRtfConversion(RTF_SHA.replace(/.$/, '0'), 'JSS3 Alpha term music Enote.rtf'), null);
  assert.equal(findApprovedRtfConversion(RTF_SHA, 'other.rtf'), null);
});

test('week labels parse from words and numerals, otherwise null', () => {
  assert.equal(weekNumber('WEEK  TWO'), 2);
  assert.equal(weekNumber('Week 8'), 8);
  assert.equal(weekNumber('scheme'), null);
});

test('exact rows verify, tolerating whitespace and case in titles', () => {
  assert.deepEqual(verifyApprovedConversionRows(entry, good()), []);
  const rows = good(); rows[1].title = 'construction of scale  a flat, d flat and g flat';
  assert.deepEqual(verifyApprovedConversionRows(entry, rows), []);
});

test('any deviation is reported: changed title, missing week, extra row, duplicate week, wrong class/subject/term', () => {
  const t = good(); t[7].title = 'MUSICAL FORM';
  assert.match(verifyApprovedConversionRows(entry, t).join('|'), /week 8 title/);
  assert.match(verifyApprovedConversionRows(entry, good().slice(0, 7)).join('|'), /expected 8 rows, parsed 7[\s\S]*week 8 missing/);
  const extra = [...good(), { ...good()[0], weekLabel: 'WEEK NINE', title: 'EXTRA' }];
  assert.match(verifyApprovedConversionRows(entry, extra).join('|'), /expected 8 rows, parsed 9[\s\S]*unexpected week 9/);
  const dup = good(); dup[3] = { ...dup[3], weekLabel: 'WEEK THREE' };
  assert.match(verifyApprovedConversionRows(entry, dup).join('|'), /parsed 2 times/);
  for (const [k, v] of [['className', 'JSS 2'], ['subjectName', 'Cultural & Creative Arts'], ['termLabel', '2nd Term']] as const) {
    const w = good(); w[0] = { ...w[0], [k]: v };
    assert.match(verifyApprovedConversionRows(entry, w).join('|'), /filed under/, k);
  }
});
