import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applySaveOutcome, buildRemarkRows, isRemarkDirty, saveSubjectRemark, MAX_REMARK_LENGTH,
} from '../../mobile/src/utils/subjectRemarks.ts';
import { describeQueuedWrite } from '../../mobile/src/offline/writeStatus.ts';

const params = { student_id: 's1', subject_id: 7, term_id: 3 };
const ok = (remark: string | null) => ({ status: 200, data: { score: { id: 1, teacher_remark: remark } } });

test('retrieval: rows are built from existing scores with saved remarks, sorted by name', () => {
  const rows = buildRemarkRows([
    { student_id: 'b', full_name: 'Zainab', teacher_remark: 'Keep it up.' },
    { student_id: 'a', full_name: 'Ada', teacher_remark: null },
  ]);
  assert.deepEqual(rows.map(r => [r.student_id, r.saved, r.draft]), [['a', '', ''], ['b', 'Keep it up.', 'Keep it up.']]);
  assert.ok(rows.every(r => !isRemarkDirty(r)), 'freshly loaded rows are not dirty');
});

test('successful save sends a remarks-only body and marks the row as saved', async () => {
  const calls: Array<{ url: string; body: any }> = [];
  const api = { put: async (url: string, body: unknown) => { calls.push({ url, body }); return ok('Good progress.'); } };
  const outcome = await saveSubjectRemark(api, { ...params, teacher_remark: 'Good progress.' });
  assert.deepEqual(outcome, { kind: 'saved', remark: 'Good progress.' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/scores/remarks');
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['student_id', 'subject_id', 'teacher_remark', 'term_id'], 'only remark fields are sent');
  for (const markField of ['ca1', 'ca2', 'exam', 'grade', 'total']) assert.ok(!(markField in calls[0].body), `${markField} is never sent`);
});

test('editing: only a changed draft is dirty, and a confirmed save replaces both saved and draft', async () => {
  let rows = buildRemarkRows([{ student_id: 's1', full_name: 'Ada', teacher_remark: 'Old.' }]);
  rows = rows.map(r => ({ ...r, draft: 'New remark.' }));
  assert.ok(isRemarkDirty(rows[0]));
  assert.ok(!isRemarkDirty({ ...rows[0], draft: '  Old.  ' }), 'whitespace-only edits are not changes');
  const outcome = await saveSubjectRemark({ put: async () => ok('New remark.') }, { ...params, teacher_remark: rows[0].draft });
  rows = applySaveOutcome(rows, 's1', outcome);
  assert.deepEqual([rows[0].saved, rows[0].draft, isRemarkDirty(rows[0])], ['New remark.', 'New remark.', false]);
});

test('clearing a remark is saved as an empty remark', async () => {
  const outcome = await saveSubjectRemark({ put: async () => ok(null) }, { ...params, teacher_remark: '' });
  assert.deepEqual(outcome, { kind: 'saved', remark: '' });
});

test('failure: server error text is shown and the typed draft is kept', async () => {
  const rows = buildRemarkRows([{ student_id: 's1', full_name: 'Ada', teacher_remark: 'Old.' }]).map(r => ({ ...r, draft: 'Typed.' }));
  for (const [status, error] of [[403, 'You can only write remarks for your assigned classes and subjects.'], [404, 'No mark has been recorded for this student, subject and term yet. Enter the mark first.'], [403, 'This class is locked for the selected term. Ask an administrator to unlock it.']] as const) {
    const outcome = await saveSubjectRemark({ put: async () => { throw { response: { status, data: { error } } }; } }, { ...params, teacher_remark: 'Typed.' });
    assert.deepEqual(outcome, { kind: 'error', message: error });
    assert.equal(applySaveOutcome(rows, 's1', outcome), rows, 'a failed save changes nothing');
  }
});

test('failure: network error gives a generic message and keeps the draft', async () => {
  const outcome = await saveSubjectRemark({ put: async () => { throw new Error('Network Error'); } }, { ...params, teacher_remark: 'Typed.' });
  assert.equal(outcome.kind, 'error');
  assert.match((outcome as { message: string }).message, /Could not save the remark/);
});

test('failure: a queued/offline 202 is never reported as saved', async () => {
  const rows = buildRemarkRows([{ student_id: 's1', full_name: 'Ada', teacher_remark: '' }]).map(r => ({ ...r, draft: 'Typed.' }));
  for (const response of [{ status: 202, data: { queued: true }, queuedOffline: true }, { status: 202, data: {} }]) {
    const outcome = await saveSubjectRemark({ put: async () => response }, { ...params, teacher_remark: 'Typed.' });
    assert.equal(outcome.kind, 'unconfirmed');
    assert.equal(applySaveOutcome(rows, 's1', outcome), rows, 'the draft stays and nothing is marked saved');
  }
});

test('failure: over-long remarks are refused before any request', async () => {
  let called = false;
  const outcome = await saveSubjectRemark({ put: async () => { called = true; return ok(''); } }, { ...params, teacher_remark: 'x'.repeat(MAX_REMARK_LENGTH + 1) });
  assert.equal(outcome.kind, 'error');
  assert.equal(called, false);
});

test('a save updates only the addressed student row', () => {
  const rows = buildRemarkRows([
    { student_id: 'a', full_name: 'Ada', teacher_remark: 'A' },
    { student_id: 'b', full_name: 'Bayo', teacher_remark: 'B' },
  ]).map(r => ({ ...r, draft: `${r.draft}!` }));
  const next = applySaveOutcome(rows, 'a', { kind: 'saved', remark: 'A!' });
  assert.deepEqual(next.map(r => [r.saved, r.draft]), [['A!', 'A!'], ['B', 'B!']]);
});

test('subject remarks screen uses the subject-loading recovery path, navigation and menu without touching marks', () => {
  const screen = readFileSync('mobile/src/screens/teacher/SubjectRemarksScreen.tsx', 'utf8');
  const subjectLoader = readFileSync('mobile/src/utils/teacherSubjectLoading.ts', 'utf8');
  const tabs = readFileSync('mobile/src/navigation/TeacherTabs.tsx', 'utf8');
  const menu = readFileSync('mobile/src/screens/teacher/TeacherClassesScreen.tsx', 'utf8');
  assert.ok(screen.includes('saveSubjectRemark(api'));
  assert.ok(screen.includes("api.get('/scores/remarks', { params: { class_name: selClass, subject_id: selSub, term_id: selTerm } })"));
  assert.ok(screen.includes('startTeacherSubjectsLoad'));
  assert.ok(subjectLoader.includes("api.get('/academic/subjects', { params: { class_name: className } })"));
  assert.ok(!/ca1|ca2|exam/.test(screen), 'the screen has no mark fields');
  assert.ok(tabs.includes('<ReportsStack.Screen name="SubjectRemarks"'));
  assert.ok(!tabs.includes('!subjectTeacher && <ReportsStack.Screen name="SubjectRemarks"'), 'subject teachers can open it');
  assert.ok(menu.includes("screen: 'SubjectRemarks'"));
  assert.ok(menu.includes("item.screen === 'SubjectRemarks'"), 'the menu shows it to subject teachers');
});

test('queued subject remarks are labelled distinctly from marks in the sync banner', () => {
  assert.equal(describeQueuedWrite('/scores/remarks'), 'Subject remark');
  assert.equal(describeQueuedWrite('/scores/bulk'), 'Scores');
});
