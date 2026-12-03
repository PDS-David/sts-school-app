// T-007: an unentered score is NULL, never 0 (mobile side).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  NOT_ENTERED, entryTotal, formatCombinedCa, formatMark, formatTotal, isEntered, toScorePayload,
} from '../../mobile/src/utils/scoreDisplay.ts';

const read = (path: string) => readFileSync(path, 'utf8');

test('toScorePayload: a blank box is null, a typed 0 is 0', () => {
  assert.equal(toScorePayload(''), null);
  assert.equal(toScorePayload('   '), null);
  assert.equal(toScorePayload('0'), 0);
  assert.equal(toScorePayload('0.0'), 0);
  assert.equal(toScorePayload('17.5'), 17.5);
});

test('isEntered / formatMark: null, undefined and blank are not entered; 0 is entered', () => {
  for (const v of [null, undefined, '', '  ', 'abc']) {
    assert.equal(isEntered(v), false, String(v));
    assert.equal(formatMark(v), NOT_ENTERED, String(v));
  }
  for (const v of [0, '0', '0.00', 12, '12.50']) assert.equal(isEntered(v), true, String(v));
  assert.equal(formatMark(0), '0');
  assert.equal(formatMark('0.00'), '0');
  assert.equal(formatMark('12.50'), '12.5');
});

test('entryTotal follows the server rule: a total only when all three marks are entered', () => {
  assert.equal(entryTotal('', '', ''), null);
  assert.equal(entryTotal('15', '', ''), null);
  assert.equal(entryTotal('15', '10', ''), null);
  assert.equal(entryTotal('0', '0', '0'), 0, 'a real zero total is shown as 0, not as a dash');
  assert.equal(entryTotal('18', '17', '50'), 85);
});

test('formatCombinedCa and formatTotal never turn NULL into 0', () => {
  assert.equal(formatCombinedCa(null, null), NOT_ENTERED);
  assert.equal(formatCombinedCa('10.00', null), NOT_ENTERED);
  assert.equal(formatCombinedCa('0.00', '0.00'), '0');
  assert.equal(formatCombinedCa('8.00', '9.50'), '17.5');
  assert.equal(formatTotal(null), NOT_ENTERED);
  assert.equal(formatTotal('0.00'), '0');
  assert.equal(formatTotal('85.00'), '85');
});

test('ScoreEntryScreen sends blank boxes as null and no longer coerces them with || 0', () => {
  const src = read('mobile/src/screens/ScoreEntryScreen.tsx');
  assert.doesNotMatch(src, /Number\(r\.(ca1|ca2|exam) \|\| 0\)/);
  assert.match(src, /buildChangedScorePayload\(/);
  const workflow = read('mobile/src/utils/scoreEntryWorkflow.ts');
  assert.match(workflow, /ca1: toScorePayload\(row\.ca1\)/);
  assert.match(workflow, /ca2: toScorePayload\(row\.ca2\)/);
  assert.match(workflow, /exam: toScorePayload\(row\.exam\)/);
  assert.doesNotMatch(src, /\{total \|\| '—'\}/, 'a real total of 0 must not render as a dash');
  assert.doesNotMatch(src, /placeholder="0"/, 'a blank box must not look like a zero');
});

test('result screens do not add NULL marks as zeros', () => {
  for (const file of ['mobile/src/screens/MyResultsScreen.tsx', 'mobile/src/screens/StudentDetailScreen.tsx']) {
    const src = read(file);
    assert.doesNotMatch(src, /Number\(s\.ca1\) \+ Number\(s\.ca2\)/, file);
    assert.doesNotMatch(src, /Number\(s\.total\)/, file);
    assert.match(src, /formatCombinedCa\(s\.ca1, s\.ca2\)/, file);
    assert.match(src, /formatTotal\(s\.total\)/, file);
  }
});

test('admin class ranking requires every expected curriculum subject and preserves competition ties', () => {
  const src = read('mobile/src/screens/AdminExtraScreens.tsx');
  assert.match(src, /filter\(item => item\.status === 'complete' && item\.expected_subject_count > 0\)/);
  assert.match(src, /previousTotal === item\.total/);
  assert.match(src, /Not ranked — incomplete assessments/);
});
