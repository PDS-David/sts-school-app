import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { mock } from 'node:test';
import {
  classPdfFileName,
  collectClassReports,
  createRunGuard,
  NO_SCORES_LABEL,
  planClassPdf,
  selectionKey,
  statusLabel,
  studentPdfStatus,
} from '../../mobile/src/utils/classTermPdf.ts';
import { renderTermReportHtml } from '../../mobile/src/utils/reportTemplate.ts';

const copies: Array<{ from: string; to: string }> = [];
const shares: Array<{ uri: string; options: any }> = [];
mock.module('react-native', { namedExports: { Platform: { OS: 'android' } } });
mock.module('expo-print', { namedExports: { printAsync: async () => undefined, printToFileAsync: async () => ({ uri: 'file:///cache/Print/abc.pdf' }) } });
mock.module('expo-sharing', { namedExports: { isAvailableAsync: async () => true, shareAsync: async (uri: string, options: any) => { shares.push({ uri, options }); } } });
const fakeFileSystem = {
  cacheDirectory: 'file:///cache/',
  makeDirectoryAsync: async () => undefined,
  deleteAsync: async () => undefined,
  copyAsync: async (args: { from: string; to: string }) => { copies.push(args); },
};
const { buildOnDemandClassTermHtml, exportOnDemandClassTermPdf, buildTeacherSubmissionReportPdf } = await import('../../mobile/src/utils/reportPdf.ts');

const read = (path: string) => readFileSync(path, 'utf8');

function student(name: string, opts: { expected?: number; complete?: boolean; attendanceMissing?: boolean } = {}) {
  const expected = opts.expected ?? 2;
  return {
    student_id: 'id-' + name,
    student_name: name,
    admission_number: null,
    is_complete: opts.complete ?? true,
    attendance_missing: opts.attendanceMissing ?? false,
    expected_subject_count: expected,
    incomplete_subject_count: opts.complete === false ? 1 : 0,
    subjects: Array.from({ length: expected }, (_, i) => ({
      subject_name: 'S' + i, missing_components: opts.complete === false && i === 0 ? ['exam'] : [], is_complete: !(opts.complete === false && i === 0),
    })),
  };
}

function report(code: 'primary' | 'secondary', name: string, subjectCount = 2, complete = true) {
  const scores = Array.from({ length: subjectCount }, (_, i) => ({
    subject_name: 'Subject ' + String(i + 1).padStart(2, '0'),
    ca1: 10, ca2: 10, exam: complete || i > 0 ? 50 : null, total: complete || i > 0 ? 70 : null, grade: complete || i > 0 ? 'A' : null,
    class_highest: 80, class_average: 65.5, teacher_remark: 'Good',
  }));
  const completed = complete ? subjectCount : subjectCount - 1;
  return {
    student: { full_name: name, admission_number: 'A1', class_name: code === 'primary' ? 'Grade 4' : 'JSS2', school_code: code },
    term: { name: 'First Term ', academic_year: '2026/2027' },
    attendance: { days_opened: 60, days_present: 58 },
    class_record: {},
    summary: {
      total_score: 70 * completed, average: 70, subject_count: completed,
      expected_subject_count: subjectCount, completed_subject_count: completed,
      incomplete_subject_count: subjectCount - completed,
      assessment_status: complete ? 'complete' : 'incomplete',
    },
    scores,
  };
}

// ── Item 5: students with no scores ─────────────────────────────────────────
test('item 5: a student with no entered scores is "No scores entered", never complete, and left out', () => {
  // The backend gate reports zero expected subjects as is_complete=true; the app must not trust that.
  const empty = { ...student('Zed Empty', { expected: 0 }), is_complete: true };
  assert.equal(studentPdfStatus(empty), 'no_scores');
  assert.equal(statusLabel('no_scores'), NO_SCORES_LABEL);
  const plan = planClassPdf([student('Bola'), empty, { ...student('Ade Empty', { expected: 0 }) }]);
  assert.deepEqual(plan.included.map(s => s.student_name), ['Bola']);
  assert.deepEqual(plan.noScores.map(s => s.student_name), ['Ade Empty', 'Zed Empty']);
  assert.equal(plan.completeCount, 1);
  assert.equal(plan.canGenerate, true);
});

test('item 5: a fetched report with no scores is moved to the no-scores list, not printed', async () => {
  const result = await collectClassReports([student('Ada'), student('Ben')], async s =>
    s.student_name === 'Ben' ? { ...report('primary', 'Ben'), scores: [] } : report('primary', 'Ada'));
  assert.equal(result.status, 'ok');
  if (result.status !== 'ok') return;
  assert.equal(result.reports.length, 1);
  assert.deepEqual(result.noScoresAfterFetch.map(s => s.student_name), ['Ben']);
});

test('item 5: the screen lists no-score names in the preview and uses the shared status label', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  assert.match(screen, /Left out \(no scores entered\)/);
  assert.match(screen, /statusLabel\(status\)/);
  assert.doesNotMatch(screen, /summary\.complete_students/, 'backend complete count includes no-score students');
});

// ── Item 6: incomplete assessments ──────────────────────────────────────────
test('item 6: incomplete students are included and their cards keep the INCOMPLETE notice', () => {
  const plan = planClassPdf([student('Ada'), student('Ben', { complete: false }), student('Chi', { attendanceMissing: true })]);
  assert.deepEqual(plan.included.map(s => s.student_name), ['Ada', 'Ben', 'Chi']);
  assert.deepEqual(plan.incomplete.map(s => s.student_name), ['Ben', 'Chi']);
  assert.equal(plan.canGenerate, true);
  const html = renderTermReportHtml(report('secondary', 'Ben', 3, false), null, '', { classPdf: true });
  assert.match(html, /INCOMPLETE ASSESSMENT — 2 of 3 expected subjects complete/);
  assert.match(html, /SUBJECTS COMPLETE \/ EXPECTED/);
  assert.doesNotMatch(html, /SUBJECTS TAKEN/);
});

test('item 6: downloading or printing with incomplete cards asks for confirmation first', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  assert.match(screen, /'Incomplete assessments'/);
  assert.match(screen, /Download anyway/);
  assert.match(screen, /Print anyway/);
});

// ── Item 7: SUBJECTS TAKEN on complete cards, teacher submission unchanged ──
test('item 7: complete class-PDF cards show SUBJECTS TAKEN with the subject count', () => {
  const html = renderTermReportHtml(report('primary', 'Ada', 4), null, '', { classPdf: true });
  assert.match(html, /<span class="label">SUBJECTS TAKEN<\/span><span class="value">4<\/span>/);
  assert.doesNotMatch(html, /SUBJECTS COMPLETE \/ EXPECTED/);
});

test('item 7: without the class-PDF option (teacher submission, single reports) the label is unchanged', async () => {
  const html = renderTermReportHtml(report('primary', 'Ada', 4), null, '');
  assert.match(html, /SUBJECTS COMPLETE \/ EXPECTED<\/span><span class="value">4 \/ 4/);
  const submission = await buildTeacherSubmissionReportPdf([report('primary', 'Ada', 4)]);
  assert.match(submission.html, /SUBJECTS COMPLETE \/ EXPECTED/);
  assert.doesNotMatch(submission.html, /SUBJECTS TAKEN/);
  const classHtml = await buildOnDemandClassTermHtml([report('primary', 'Ada', 4)], 'admin');
  assert.match(classHtml, /SUBJECTS TAKEN/);
});

// ── Item 8: a failed report blocks the whole PDF ────────────────────────────
test('item 8: if any report fails to load, no reports are returned and the student is named', async () => {
  const result = await collectClassReports([student('Ada'), student('Ben'), student('Chi')], async s => {
    if (s.student_name === 'Ben') throw { response: { data: { error: 'Server unavailable' } } };
    return report('primary', s.student_name);
  }, { batchSize: 2 });
  assert.equal(result.status, 'failed');
  if (result.status !== 'failed') return;
  assert.deepEqual(result.failed, [{ student_id: 'id-Ben', student_name: 'Ben', message: 'Server unavailable' }]);
  assert.ok(!('reports' in result));
});

test('item 8: the screen shows failed names, produces no preview and offers Retry', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  const failedBranch = screen.slice(screen.indexOf("result.status === 'failed'"), screen.indexOf("result.status === 'failed'") + 120);
  assert.match(failedBranch, /setFailed\(result\.failed\);\s*return;/);
  assert.match(screen, /No PDF was produced/);
  assert.match(screen, /label="Retry" variant="outline" onPress=\{\(\) => \{ void preparePreview\(lastMode\); \}\}/);
});

// ── Item 9: nobody has scores ───────────────────────────────────────────────
test('item 9: when no student has scores both buttons are disabled with a reason', () => {
  const plan = planClassPdf([student('Ada', { expected: 0 }), student('Ben', { expected: 0 })]);
  assert.equal(plan.canGenerate, false);
  assert.match(plan.disabledReason, /No student in this class has any scores/);
  assert.equal(planClassPdf([]).canGenerate, false);
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  assert.match(screen, /const buttonsDisabled = busy \|\| loading \|\| !loaded \|\| !plan\.canGenerate;/);
  assert.equal(screen.match(/disabled=\{buttonsDisabled\}/g)?.length, 2);
  assert.match(screen, /\{!plan\.canGenerate && <Text[^>]*>\{plan\.disabledReason\}<\/Text>\}/);
});

// ── Item 11: selection changes never reuse an earlier file ──────────────────
test('item 11: a run started for one selection is not current after the selection changes', () => {
  const guard = createRunGuard();
  const a = selectionKey('primary', 'Grade 4', 3);
  const b = selectionKey('primary', 'Grade 5', 3);
  const token = guard.start(a);
  assert.equal(guard.isCurrent(token, a), true);
  assert.equal(guard.isCurrent(token, b), false);
  guard.invalidate();
  assert.equal(guard.isCurrent(token, a), false);
  const second = guard.start(a);
  assert.equal(guard.isCurrent(token, a), false, 'an older run on the same key is also stale');
  assert.equal(guard.isCurrent(second, a), true);
});

test('item 11: report collection stops when the selection changes mid-run', async () => {
  let cancelled = false;
  const fetched: string[] = [];
  const result = await collectClassReports([student('A'), student('B'), student('C'), student('D')], async s => {
    fetched.push(s.student_name);
    if (s.student_name === 'B') cancelled = true;
    return report('primary', s.student_name);
  }, { batchSize: 2, isCancelled: () => cancelled });
  assert.equal(result.status, 'cancelled');
  assert.deepEqual(fetched, ['A', 'B']);
});

test('item 11: the screen clears preview and results on every selection change and keeps no saved file', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  const effect = screen.slice(screen.indexOf('useEffect(() => {\n    guard.invalidate();'), screen.indexOf('}, [currentKey, guard]);'));
  for (const reset of ['guard.invalidate()', 'setPreview(null)', 'setFailed([])', 'setProgress(null)']) assert.ok(effect.includes(reset), reset);
  assert.match(screen, /current\.key !== keyRef\.current/);
  assert.doesNotMatch(screen, /generatedPdfUri|generatedKey|class-term-reports\/generate|class-term-reports\/'|report_html/);
});

// ── Items 2, 4, 12, 13 and admin-only ───────────────────────────────────────
test('every tap fetches the latest completeness list, then each report with pdf_gate=true', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  const prepare = screen.slice(screen.indexOf('const preparePreview'), screen.indexOf('const runConfirmed'));
  assert.ok(prepare.indexOf('fetchCompleteness()') < prepare.indexOf("'/scores/report/'"));
  assert.match(prepare, /pdf_gate: true/);
});

test('item 13: no automatic-generation switch, automatic generation or saved-document card remains', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  assert.doesNotMatch(screen, /Switch|auto_generate|autoGenerate|class-term-report-settings|setInterval|Consolidated class result ready/);
});

test('item 4: pages are one per student in name order with the right school, logo and labels', async () => {
  const html = await buildOnDemandClassTermHtml([report('secondary', 'Chidi'), report('secondary', 'Ade')].reverse(), 'admin');
  assert.equal(html.split('class="class-report-page"').length - 1, 2);
  assert.match(html, /Sow the Seed Model College/);
  assert.match(html, /We all shall be taught of God/);
  assert.match(html, /Olosan Road, Alakia, Ibadan/);
  assert.match(html, /\.logo \{ background-image: url\('data:image/);
  assert.match(html, /CA 1<br>\(15\)/);
  assert.match(html, /PRINCIPAL'S REMARK/);
  const primary = await buildOnDemandClassTermHtml([report('primary', 'Ada')], 'admin');
  assert.match(primary, /Sow the Seed Nursery &amp; Primary School/);
  assert.match(primary, /CA 1<br>\(20\)/);
  assert.match(primary, /HEAD TEACHER'S REMARK/);
  const results = await collectClassReports([student('Zara'), student('ade'), student('Bola')], async s => report('primary', s.student_name));
  assert.equal(results.status, 'ok');
  if (results.status === 'ok') assert.deepEqual(results.reports.map((r: any) => r.student.full_name), ['ade', 'Bola', 'Zara']);
});

test('item 12: file name is "<School> <Class> <Term> <Session>.pdf" and the shared file carries it', async () => {
  const name = classPdfFileName('Sow the Seed Model College', 'JSS 2', 'First Term ', '2026/2027');
  assert.equal(name, 'Sow the Seed Model College JSS 2 First Term 2026-2027.pdf');
  copies.length = 0; shares.length = 0;
  await exportOnDemandClassTermPdf('<html></html>', name, 'admin', fakeFileSystem);
  assert.equal(copies.length, 1);
  assert.equal(copies[0].to, 'file:///cache/class-term-pdf/' + encodeURIComponent(name));
  assert.equal(shares[0].uri, copies[0].to);
  assert.equal(shares[0].options.mimeType, 'application/pdf');
});

test('a non-admin cannot build, print or export the class PDF', async () => {
  for (const role of ['teacher', 'student', 'finance_admin', undefined]) {
    await assert.rejects(() => buildOnDemandClassTermHtml([report('primary', 'Ada')], role), /not permitted/);
    await assert.rejects(() => exportOnDemandClassTermPdf('<html></html>', 'x.pdf', role, fakeFileSystem), /not permitted/);
  }
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  assert.match(screen, /const isAdmin = user\?\.role === 'admin' && canPrintOrExportReports\(user\?\.role\);/);
  for (const handler of ['const preparePreview', 'const runConfirmed']) {
    const body = screen.slice(screen.indexOf(handler), screen.indexOf(handler) + 200);
    assert.match(body, /if \(!isAdmin/, handler + ' re-checks the role');
  }
  assert.match(screen, /\{isAdmin && <Card/);
  assert.match(screen, /visible=\{!!preview && isAdmin\}/);
  const finance = read('mobile/src/navigation/FinanceAdminTabs.tsx');
  assert.doesNotMatch(finance, /ClassTermResults/);
});

test('preview comes before download or print: buttons open the preview, actions live inside it', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  assert.match(screen, /label="Download class PDF" onPress=\{\(\) => \{ void preparePreview\('download'\); \}\}/);
  assert.match(screen, /label="Print" variant="outline" onPress=\{\(\) => \{ void preparePreview\('print'\); \}\}/);
  assert.match(screen, /<ClassPdfPreview html=\{preview\.html\} \/>/);
  assert.match(screen, /onPress=\{\(\) => confirmAction\('download'\)\}/);
  assert.match(screen, /onPress=\{\(\) => confirmAction\('print'\)\}/);
  const prepare = screen.slice(screen.indexOf('const preparePreview'), screen.indexOf('const runConfirmed'));
  assert.doesNotMatch(prepare, /exportOnDemandClassTermPdf|printReportHtml/);
});

test('repeat taps are blocked while generating', () => {
  const screen = read('mobile/src/screens/admin/ClassTermResultsScreen.tsx');
  assert.match(screen, /if \(!isAdmin \|\| busyRef\.current/);
  assert.match(screen, /if \(!isAdmin \|\| !current \|\| busyRef\.current\) return;/);
  assert.match(screen, /Loading student reports/);
});
