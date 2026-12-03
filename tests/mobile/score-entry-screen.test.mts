import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync('mobile/src/screens/ScoreEntryScreen.tsx', 'utf8');

test('class-only, subject-only, mixed-role and multi-class teachers use server-approved score-entry classes', () => {
  assert.match(source, /const isTeacher = user\?\.role === 'teacher';/);
  assert.match(source, /scope: isTeacher \? 'score_entry' : undefined/);
  assert.doesNotMatch(source, /!user\.assigned_class|user\?\.assigned_class|assigned_class_names|assigned_subject_ids/);
  // No teacher-type split: every teacher follows the same server-driven class/subject flow.
  assert.match(source, /if \(!isTeacher \|\| !selClass\) return;/);
  assert.match(source, /class_name: selClass/);
  assert.match(source, /setClasses\(cls\)/);
});

test('each selected class loads its own authorized subjects; class changes clear stale selections', () => {
  assert.match(source, /params: \{ school_code: effectiveSchoolCode \?\? undefined, class_name: selClass \}/);
  assert.match(source, /if \(value === selClass\) return;/);
  const change = source.slice(source.indexOf('onValueChange={value => {'), source.indexOf('accessibilityLabel="Select score-entry-class"'));
  assert.match(change, /setSelClass\(value\)/);
  assert.match(change, /setSelSub\(''\)/);
  assert.match(change, /setSubjects\(isTeacher \? \[\] : subjects\)/);
  assert.match(change, /setSavedMarks\(\{\}\)/);
});

test('unauthorized class/subject combinations are not granted by client state', () => {
  assert.match(source, /api\.get\('\/academic\/subjects', \{/);
  assert.match(source, /if \(!cancelled\) \{/);
  assert.match(source, /setSubjects\(\[\]\);\s*setSelSub\(''\);\s*setSetupError\(/);
  // There is no fallback to the whole-school teacher subject list on a failed class lookup.
  assert.doesNotMatch(source, /catch[\s\S]{0,300}setSubjects\(prev => prev\.length \? prev/);
});

test('untouched blank student rows stay out of the bulk-save payload', () => {
  assert.match(source, /const hasEnteredValue = r\.ca1\.trim\(\) !== '' \|\| r\.ca2\.trim\(\) !== '' \|\| r\.exam\.trim\(\) !== '' \|\| r\.teacher_remark\.trim\(\) !== ''/);
  assert.match(source, /if \(!saved\) return hasEnteredValue/);
  assert.match(source, /if \(!payload\.length\)/);
});

test('blank components always serialize as NULL, including new partial rows and clearing saved marks', () => {
  assert.ok(source.includes('ca1: toScorePayload(r.ca1)'));
  assert.ok(source.includes('ca2: toScorePayload(r.ca2)'));
  assert.ok(source.includes('exam: toScorePayload(r.exam)'));
  assert.ok(!source.includes('return previouslySaved ? null : 0'));
});

test('partial clearing preserves entered values in the other components', () => {
  assert.ok(source.includes('ca1: toScorePayload(r.ca1),'));
  assert.ok(source.includes('ca2: toScorePayload(r.ca2),'));
  assert.ok(source.includes('exam: toScorePayload(r.exam),'));
});

test('a deliberately entered zero remains numeric zero and is never converted to null', () => {
  const helper = readFileSync('mobile/src/utils/scoreDisplay.ts', 'utf8');
  assert.ok(helper.includes("return raw.trim() === '' ? null : Number(raw);"));
});
  
test('saved-state tracking advances only after a server-confirmed save', () => {
  const branch = source.slice(source.indexOf('const response = await api.post'), source.indexOf('} catch (e: any)', source.indexOf('const response = await api.post')));
  assert.ok(branch.indexOf('if (!isServerConfirmedWrite(response))') < branch.indexOf('setSavedMarks(prev =>'));
  assert.match(branch, /setSavedMarks\(prev => \{/);
  assert.match(branch, /ca1: score\.ca1 === null \? '' : String\(score\.ca1\)/);
});
