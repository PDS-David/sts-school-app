import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  hasTeacherClassReportingAccess,
  teacherStudentReportDestination,
} from '../../mobile/src/utils/teacherReporting.ts';

const read = (path: string) => readFileSync(path, 'utf8');

test('teacher roster selections always open the scoped, read-only teacher report viewer', () => {
  assert.equal(teacherStudentReportDestination('teacher'), 'TeacherReport');
  assert.equal(teacherStudentReportDestination('admin'), 'StudentDetail');
  assert.equal(teacherStudentReportDestination('student'), 'StudentDetail');
});

test('Add Student class picker uses approved class-teacher assignments, not legacy claims', () => {
  const addStudent = read('mobile/src/screens/AddStudentScreen.tsx');
  assert.match(addStudent, /scope: 'attendance'/);
  assert.doesNotMatch(addStudent, /user\?\.(?:assigned_class|assigned_class_names)/);
});

test('class-teacher menu visibility follows server-returned approved assignments', () => {
  assert.equal(hasTeacherClassReportingAccess([]), false);
  assert.equal(hasTeacherClassReportingAccess(['Primary 4']), true);
  assert.equal(hasTeacherClassReportingAccess(['Primary 4', 'Primary 6']), true);
  const menu = read('mobile/src/screens/teacher/TeacherClassesScreen.tsx');
  assert.match(menu, /scope: 'attendance'/);
  assert.match(menu, /hasTeacherClassReportingAccess\(classTeacherClasses\)/);
  assert.match(menu, /label: 'Promote \/ Retain \/ Demote'/);
});

test('teacher report navigation does not rely on legacy assignment claims', () => {
  const helper = read('mobile/src/utils/teacherReporting.ts');
  const roster = read('mobile/src/screens/StudentsScreen.tsx');
  const tabs = read('mobile/src/navigation/TeacherTabs.tsx');
  assert.doesNotMatch(helper, /assigned_class/);
  assert.doesNotMatch(roster, /assigned_class/);
  assert.doesNotMatch(tabs, /assigned_class|subjectTeacher/);
  assert.match(roster, /Authorized Class/);
  assert.match(roster, /selectedClass === 'all'/);
  assert.match(roster, /selectedClass !== 'all' && !students\.some\(student => student\.class_name === selectedClass\)/);
  assert.match(roster, /navigation\.navigate\('TeacherStudentRecord'/);
  assert.doesNotMatch(roster, /classTeacherScope/);
  assert.match(tabs, /name="TeacherReport" component=\{TeacherReportScreen\}/);
  assert.match(tabs, /name="TeacherSessionReport" component=\{TeacherSessionReportScreen\}/);
});

test('mixed-role class remarks picker is limited to approved class-teacher classes', () => {
  const remarks = read('mobile/src/screens/teacher/ReportRemarksScreen.tsx');
  assert.match(remarks, /scope: 'attendance'/);
  assert.match(remarks, /allStudents\.filter\(\(student: any\) => classTeacherClasses\.has\(student\.class_name\)\)/);
});

test('dedicated teacher term/session reports provide period selection and show subject remarks', () => {
  const term = read('mobile/src/screens/teacher/TeacherReportScreen.tsx');
  const session = read('mobile/src/screens/teacher/TeacherSessionReportScreen.tsx');
  for (const src of [term, session]) {
    assert.doesNotMatch(src, /printReportHtml|exportReportHtml|reportPdf/);
    assert.doesNotMatch(src, /assigned_class/);
  }
  assert.match(term, /Reporting Term/);
  assert.match(term, /term_id=\$\{termId\}/);
  assert.match(term, /score\.teacher_remark/);
  assert.match(term, /class_teacher_remark/);
  assert.match(term, /attendance/);
  assert.match(term, /report\.report_scope === 'class_teacher'/);
  assert.match(term, /report\.report_scope === 'subject_only'/);
  assert.match(term, /\{hasClassContext && \(/);
  assert.match(term, /attendance\?\.days_opened/);
  assert.match(session, /Reporting Session/);
  assert.match(session, /academic_year=\$\{encodeURIComponent\(year\)\}/);
  assert.match(session, /is_complete_session/);
  assert.match(session, /report\.report_scope === 'class_teacher'/);
  assert.match(session, /report\.report_scope === 'subject_only'/);
});
test('class reporting completeness is reachable and lists the exact students and subjects still outstanding', () => {
  const menu = read('mobile/src/screens/teacher/TeacherClassesScreen.tsx');
  const tabs = read('mobile/src/navigation/TeacherTabs.tsx');
  const dashboard = read('mobile/src/screens/teacher/TeacherDashboardHomeScreen.tsx');
  const analytics = read('mobile/src/screens/teacher/TeacherAnalyticsScreen.tsx');
  const route = read('backend/src/routes/scores.ts');
  assert.match(menu, /label: 'Reporting Completeness'/);
  assert.match(menu, /screen: 'TeacherAnalytics'/);
  assert.match(tabs, /name="TeacherAnalytics" component=\{TeacherAnalyticsScreen\}/);
  assert.match(dashboard, /Review reporting completeness and outstanding marks/);
  assert.match(analytics, /pending_students/);
  assert.match(analytics, /pending_subjects/);
  assert.match(analytics, /pending_attendance_records/);
  assert.match(analytics, /pending_attendance_students/);
  assert.match(route, /pending_attendance_students:/);
  assert.match(analytics, /No reporting subjects have been selected or approved/);
  assert.match(analytics, /A completely unentered assessment is not treated as an outstanding mark/);
  assert.match(route, /pending_attendance_records:/);
  assert.match(analytics, /selectedClass \? \{ class_name: selectedClass \}/);
  assert.match(route, /pending_students: pendingStudentRows/);
  assert.match(route, /HAVING COUNT\(\*\) FILTER \(WHERE sc\.student_id IS NOT NULL AND sc\.total IS NULL/);
});


test('teachers prepare report snapshots offline and upload them into an administrator review queue', () => {
  const menu = read('mobile/src/screens/teacher/TeacherClassesScreen.tsx');
  const tabs = read('mobile/src/navigation/TeacherTabs.tsx');
  const screen = read('mobile/src/screens/teacher/TeacherReportSubmissionScreen.tsx');
  const pdf = read('mobile/src/utils/reportPdf.ts');
  const client = read('mobile/src/api/client.ts');
  const backend = read('backend/src/routes/reportSubmissions.ts');
  const migration = read('backend/migrations/0031_teacher_report_submissions.sql');
  const adminTabs = read('mobile/src/navigation/AdminTabs.tsx');
  const adminMore = read('mobile/src/screens/admin/AdminMoreScreen.tsx');
  const adminScreen = read('mobile/src/screens/admin/ReportSubmissionInboxScreen.tsx');
  assert.match(menu, /Generate & Submit Reports/);
  assert.match(tabs, /name="TeacherReportSubmission"/);
  assert.match(screen, /Prepare offline report data/);
  assert.match(screen, /Generate PDF offline/);
  assert.match(screen, /Teachers can view student reports.*Only administrators can download and print submitted PDFs/s);
  assert.doesNotMatch(screen, /Sharing\.shareAsync|Print\.printAsync|shareGeneratedReportPdf/);
  assert.match(screen, /Submit report online/);
  assert.match(screen, /FileSystem\.documentDirectory/);
  assert.match(screen, /pendingReportWrites/);
  assert.match(screen, /getOutbox/);
  assert.match(pdf, /buildTeacherSubmissionReportPdf/);
  assert.match(client, /url\.startsWith\('\/report-submissions'\)/);
  assert.match(client, /responseType === 'arraybuffer' \|\| res\.config\.responseType === 'blob'/);
  assert.match(backend, /router\.post\(/);
  assert.match(backend, /requireRole\('teacher'\)/);
  assert.match(backend, /router\.patch\('\/:id\/review'/);
  assert.match(backend, /requireRole\('admin'\)/);
  assert.match(backend, /file\.buffer\.subarray\(0, 5\)/);
  assert.match(backend, /roster_count/);
  assert.match(migration, /teacher_report_submissions/);
  assert.match(migration, /report_pdf BYTEA/);
  assert.match(adminTabs, /name="ReportSubmissionInbox"/);
  assert.match(adminMore, /Teacher Report Submissions/);
  assert.match(adminScreen, /Download \/ view PDF/);
  assert.match(adminScreen, /Accept/);
  assert.match(adminScreen, /Return/);
});

test('teacher record entry is independent of placement and report preparation shows every student issue', () => {
  const record = read('mobile/src/screens/teacher/TeacherStudentRecordScreen.tsx');
  const submission = read('mobile/src/screens/teacher/TeacherReportSubmissionScreen.tsx');
  const dashboard = read('mobile/src/screens/teacher/TeacherDashboardHomeScreen.tsx');
  const classes = read('mobile/src/screens/teacher/TeacherClassesScreen.tsx');
  assert.doesNotMatch(record, /rosterProgressionSaved \? <Card/);
  assert.doesNotMatch(record, /Confirm this student's placement first/);
  assert.match(record, /Promotion, retention and demotion are separate roster decisions and do not block record entry/);
  assert.match(record, /Enter or correct this student's records/);
  assert.match(dashboard, /Class teachers can enter marks, attendance and report remarks for their approved classes at any time/);
  assert.match(classes, /as a separate roster action/);
  assert.match(submission, /const problems: string\[\] = \[\]/);
  assert.match(submission, /problems\.push\(student\.full_name/);
  assert.match(submission, /let studentHasProblems = false/);
  assert.match(submission, /if \(!studentHasProblems\)/);
  assert.match(submission, /Report preparation found ' \+ problems\.length/);
  assert.match(submission, /problems\.map\(\(problem, index\)/);
  assert.match(submission, /catch \(studentError: any\)/);
  assert.match(submission, /daysOpenedNotConfigured/);
  assert.match(submission, /Days School Opened is not configured for this term/);
  assert.match(submission, /Could not load approved classes/);
  assert.match(submission, /No approved classes are available/);
  assert.match(submission, /No reporting terms are configured/);
  assert.match(submission, /getFailedWrites/);
  assert.match(submission, /tap Retry for pending changes/);
  assert.match(submission, /tap Review/);
  assert.match(submission, /sign in again and tap Retry/);
  assert.match(submission, /needs_reprepare/);
  assert.match(submission, /Prepare report again/);
});
