import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync('mobile/src/screens/ScoreEntryScreen.tsx', 'utf8');


test('subject retry is independent from initial setup retry and does not reset selected class', () => {
  const subjectEffect = source.slice(source.indexOf('// Every teacher loads subjects'), source.indexOf('// Fetch just the selected class'));
  const retryStart = source.indexOf('if (setupError)');
  const retryUi = source.slice(retryStart, source.indexOf('if (isAdmin && !effectiveSchoolCode)', retryStart));
  assert.match(source, /const \[subjectRetry, setSubjectRetry\] = useState\(0\)/);
  assert.match(subjectEffect, /\[isTeacher, selClass, effectiveSchoolCode, subjectRetry\]/);
  assert.doesNotMatch(subjectEffect, /setupRetry/);
  const subjectRetryBranch = retryUi.slice(retryUi.indexOf('if (isTeacher && subjectLookupFailed)'), retryUi.indexOf('} else {'));
  assert.match(subjectRetryBranch, /setSubjectRetry\(v => v \+ 1\)/);
  assert.doesNotMatch(subjectRetryBranch, /setSelClass\(|setSetupRetry\(/);
});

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
  assert.match(source, /startCancellableRequest\(api\.get\('\/academic\/subjects'/);
  assert.match(source, /onError: \(\) => \{\s*setSubjects\(\[\]\);\s*setSelSub\(''\);\s*setSubjectLookupFailed\(true\);\s*setSetupError\(/);
  // There is no fallback to the whole-school teacher subject list on a failed class lookup.
  assert.doesNotMatch(source, /catch[\s\S]{0,300}setSubjects\(prev => prev\.length \? prev/);
});

test('untouched blank student rows stay out of the bulk-save payload', () => {
  assert.match(source, /buildChangedScorePayload\(rows, savedMarks, Number\(selSub\), Number\(selTerm\)\)/);
  assert.match(source, /if \(!payload\.length\)/);
});

test('blank components always serialize as NULL, including new partial rows and clearing saved marks', () => {
  const workflow = readFileSync('mobile/src/utils/scoreEntryWorkflow.ts', 'utf8');
  assert.match(source, /buildChangedScorePayload\(/);
  assert.match(workflow, /ca1: toScorePayload\(row\.ca1\)/);
  assert.match(workflow, /ca2: toScorePayload\(row\.ca2\)/);
  assert.match(workflow, /exam: toScorePayload\(row\.exam\)/);
  assert.ok(!workflow.includes('return previouslySaved ? null : 0'));
});

test('partial clearing preserves entered values in the other components', () => {
  const workflow = readFileSync('mobile/src/utils/scoreEntryWorkflow.ts', 'utf8');
  assert.match(workflow, /ca1: toScorePayload\(row\.ca1\)/);
  assert.match(workflow, /ca2: toScorePayload\(row\.ca2\)/);
  assert.match(workflow, /exam: toScorePayload\(row\.exam\)/);
});

test('a deliberately entered zero remains numeric zero and is never converted to null', () => {
  const helper = readFileSync('mobile/src/utils/scoreDisplay.ts', 'utf8');
  assert.ok(helper.includes("return raw.trim() === '' ? null : Number(raw);"));
});
  
test('saved-state tracking advances only after a server-confirmed save', () => {
  const branch = source.slice(source.indexOf('const response = await api.post'), source.indexOf('} catch (e: any)', source.indexOf('const response = await api.post')));
  assert.ok(branch.indexOf('if (!isServerConfirmedWrite(response))') < branch.indexOf('setSavedMarks(prev =>'));
  assert.match(branch, /setSavedMarks\(prev => applyConfirmedScorePayload\(prev, payload\)\)/);
  const workflow = readFileSync('mobile/src/utils/scoreEntryWorkflow.ts', 'utf8');
  assert.match(workflow, /ca1: score\.ca1 === null \? '' : String\(score\.ca1\)/);
});
