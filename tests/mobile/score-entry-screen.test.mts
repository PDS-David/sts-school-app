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
  assert.match(source, /setSubjects\(\[\]\);\s*setSelSub\(''\);\s*setSubjectLookupFailed\(true\);\s*setSetupError\(/);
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


test('subject retry repeats only the selected class subject lookup', () => {
  assert.match(source, /const \[subjectRetry, setSubjectRetry\] = useState\(0\)/);
  assert.match(source, /const \[subjectLookupFailed, setSubjectLookupFailed\] = useState\(false\)/);
  assert.match(source, /\}, \[isTeacher, selClass, effectiveSchoolCode, subjectRetry\]\)/);
  assert.match(source, /retryLabel=\{isTeacher && subjectLookupFailed \? 'Retry subjects' : 'Retry loading'\}/);
  const retry = source.slice(source.indexOf("if (isTeacher && subjectLookupFailed)"), source.indexOf("} else {", source.indexOf("if (isTeacher && subjectLookupFailed)")));
  assert.match(retry, /setSubjectRetry\(v => v \+ 1\)/);
  assert.doesNotMatch(retry, /setSetupRetry|setSelClass|setLoading/);
});

test('subject retry preserves the selected class and clears only failed lookup state on class change', () => {
  const retry = source.slice(source.indexOf("if (isTeacher && subjectLookupFailed)"), source.indexOf("} else {", source.indexOf("if (isTeacher && subjectLookupFailed)")));
  assert.doesNotMatch(retry, /setSelClass|setClasses|setSetupRetry/);
  const change = source.slice(source.indexOf('onValueChange={value => {'), source.indexOf('accessibilityLabel="Select score-entry-class"'));
  assert.match(change, /setSelClass\(value\)/);
  assert.match(change, /setSetupError\(''\)/);
  assert.match(change, /setSubjectLookupFailed\(false\)/);
});

test('late subject responses are ignored after the selected class changes or the screen unmounts', () => {
  const effect = source.slice(source.indexOf('// Every teacher loads subjects'), source.indexOf('// Fetch just the selected class'));
  assert.match(effect, /let cancelled = false/);
  assert.match(effect, /if \(cancelled\) return;[\s\S]*setSubjects\(classSubjects\)/);
  assert.match(effect, /if \(!cancelled\) \{[\s\S]*setSubjectLookupFailed\(true\)/);
  assert.match(effect, /return \(\) => \{ cancelled = true; \}/);
});

test('late saved-score responses cannot overwrite a newer class, subject or term selection', () => {
  const effect = source.slice(source.indexOf('// Rebuild rows when class/subject/term changes.'), source.indexOf('const updateRow'));
  assert.match(effect, /let cancelled = false/);
  assert.match(effect, /if \(cancelled\) return;[\s\S]*const scoreMap/);
  assert.match(effect, /return \(\) => \{ cancelled = true; \}/);
});

test('saved-score mapping preserves student identity and maps nullable components to editable blanks', () => {
  assert.match(source, /scoreMap\[sc.student_id\] = sc/);
  assert.match(source, /loadedSavedMarks\[sc.student_id\] = \{/);
  assert.match(source, /ca1: String\(sc.ca1 \?\? ''\), ca2: String\(sc.ca2 \?\? ''\), exam: String\(sc.exam \?\? ''\)/);
  assert.match(source, /student_id: s.id,[\s\S]*ca1: String\(scoreMap\[s.id\]\?\.ca1 \?\? ''\)/);
});

test('failed saves do not advance the saved baseline', () => {
  const save = source.slice(source.indexOf('const response = await api.post'), source.indexOf('const handleAddSubject'));
  const failed = save.slice(save.indexOf('} catch (e: any)'), save.indexOf('} finally'));
  assert.match(failed, /Could not save scores/);
  assert.doesNotMatch(failed, /setSavedMarks/);
  assert.match(save, /if \(!isServerConfirmedWrite\(response\)\)/);
  assert.match(save, /setSavedMarks\(prev => \{/);
});

test('teachers with at least one selected subject are told how to select a missing one', () => {
  // Shown only to teachers, only when the picker has subjects (the empty list has its own message).
  assert.match(source, /\{isTeacher && subjects\.length > 0 \? \(\s*<Text style=\{\{ color: Colors\.textSub, fontSize: Fonts\.sizes\.xs, marginTop: 6 \}\}>\s*Can't see a subject\? Select it for this class in Student Reports → Manage Subjects\./);
  assert.match(source, /isTeacher && subjects\.length === 0/);
  // The hint is guidance only: the client still shows just the subjects selected for the class.
  assert.match(source, /returnedSubjects\.filter\(\(subject: any\) => subject\.selected_for_class\)/);
});
