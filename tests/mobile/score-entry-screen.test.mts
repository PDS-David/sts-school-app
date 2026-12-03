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


test('subject lookup retry and stale-response cancellation are wired', () => {
  const effect = source.slice(source.indexOf('// Every teacher loads subjects'), source.indexOf('// Fetch just the selected class'));
  assert.match(source, /\}, \[isTeacher, selClass, effectiveSchoolCode, setupRetry\]\);/);
  assert.match(effect, /let cancelled = false;/);
  assert.match(effect, /if \(cancelled\) return;/);
  assert.match(effect, /return \(\) => \{ cancelled = true; \};/);
  assert.match(source, /setSetupRetry\(v => v \+ 1\)/);
});

test('class change clears the previous subject, rows and saved baseline', () => {
  const picker = source.slice(source.indexOf('onValueChange={value => {'), source.indexOf('accessibilityLabel="Select score-entry-class"'));
  for (const reset of ["setSelSub('')", 'setRows([])', 'setSavedMarks({})', "setScoresError('')"]) {
    assert.ok(picker.includes(reset), reset);
  }
});

test('saved-score read populates editable values and baseline while ignoring stale responses', () => {
  const effect = source.slice(source.indexOf('// Rebuild rows when class/subject/term changes'), source.indexOf('const updateRow'));
  assert.match(effect, /setSavedMarks\(loadedSavedMarks\)/);
  assert.match(effect, /ca1: String\(scoreMap\[s\.id\]\?\.ca1 \?\? ''\)/);
  assert.match(effect, /if \(cancelled\) return;/);
  assert.match(effect, /return \(\) => \{ cancelled = true; \};/);
});

test('failed roster and saved-score reads display retry controls', () => {
  assert.match(source, /setRosterError\('Could not load this class roster/);
  assert.match(source, /setScoresError\('Could not load saved scores/);
  assert.match(source, /Retry roster/);
  assert.match(source, /Retry saved scores/);
  assert.match(source, /\{rosterError \? \(/);
  assert.match(source, /: scoresError \? \(/);
});

test('failed and queued score writes do not advance the saved baseline', () => {
  const save = source.slice(source.indexOf('const response = await api.post'), source.indexOf('const handleAddSubject'));
  const queued = save.indexOf('if (!isServerConfirmedWrite(response))');
  const baseline = save.indexOf('setSavedMarks(prev =>');
  const failure = save.indexOf('} catch (e: any)');
  assert.ok(queued >= 0 && baseline > queued);
  assert.ok(failure > baseline);
  assert.match(save, /UNCONFIRMED_WRITE_TITLE/);
  assert.match(save, /Could not save scores/);
});


test('retrying a failed class-subject lookup must preserve the selected class', () => {
  const setupEffect = source.slice(source.indexOf('useEffect(() => {'), source.indexOf('// Every teacher loads subjects'));
  const subjectEffect = source.slice(source.indexOf('// Every teacher loads subjects'), source.indexOf('// Fetch just the selected class'));
  // Initial setup and class-specific subject retries must be independent. A subject retry
  // must not rerun setup's setSelClass(firstClass) and silently switch the teacher's class.
  assert.match(subjectEffect, /subjectRetry/);
  assert.doesNotMatch(subjectEffect, /setupRetry/);
  assert.doesNotMatch(setupEffect, /\\[effectiveSchoolCode, setupRetry, isTeacher\\]/);
});
