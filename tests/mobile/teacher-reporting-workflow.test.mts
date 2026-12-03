import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  hasTeacherClassReportingAccess,
  isTeacherClassTeacherForClass,
  teacherStudentReportDestination,
} from '../../mobile/src/utils/teacherReporting.ts';

const read = (path: string) => readFileSync(path, 'utf8');

test('approved class-teacher assignments control class-level reporting per physical class', () => {
  const approvedClasses = ['Primary 4', 'Primary 6'];
  assert.equal(hasTeacherClassReportingAccess(approvedClasses), true);
  assert.equal(isTeacherClassTeacherForClass('Primary 4', approvedClasses), true);
  assert.equal(isTeacherClassTeacherForClass('Primary 6', approvedClasses), true);
  assert.equal(isTeacherClassTeacherForClass('Primary 5', approvedClasses), false);
  assert.equal(teacherStudentReportDestination('teacher', 'Primary 4', approvedClasses), 'StudentDetail');
  assert.equal(teacherStudentReportDestination('teacher', 'Primary 5', approvedClasses), 'MyResults');
});

test('subject-only teachers can open the read-only report for approved students', () => {
  assert.equal(hasTeacherClassReportingAccess([]), false);
  assert.equal(teacherStudentReportDestination('teacher', 'JSS 2', []), 'MyResults');
  assert.equal(teacherStudentReportDestination('teacher', 'JSS 2', ['JSS 1']), 'MyResults');
});

test('mixed-role teachers get class-level detail only in their class-teacher classes', () => {
  const approvedClassTeacherClasses = ['Primary 4'];
  assert.equal(teacherStudentReportDestination('teacher', 'Primary 4', approvedClassTeacherClasses), 'StudentDetail');
  assert.equal(teacherStudentReportDestination('teacher', 'Primary 5', approvedClassTeacherClasses), 'MyResults');
});

test('teacher report routing never depends on legacy assignment claims', () => {
  const helper = read('mobile/src/utils/teacherReporting.ts');
  const roster = read('mobile/src/screens/StudentsScreen.tsx');
  const detail = read('mobile/src/screens/StudentDetailScreen.tsx');
  const tabs = read('mobile/src/navigation/TeacherTabs.tsx');
  assert.doesNotMatch(helper, /assigned_class/);
  assert.doesNotMatch(roster, /assigned_class/);
  assert.doesNotMatch(detail, /assigned_class/);
  assert.doesNotMatch(tabs, /assigned_class|subjectTeacher/);
  assert.match(roster, /scope: 'attendance'/);
  assert.match(roster, /navigation\.navigate\('MyResults', \{ parentStudentId: s\.id \}\)/);
});

test('score and remark entry resolve the selected class from approved grants, including mixed-role teachers', () => {
  const scoreEntry = read('mobile/src/screens/ScoreEntryScreen.tsx');
  const remarks = read('mobile/src/screens/teacher/ReportRemarksScreen.tsx');
  assert.doesNotMatch(scoreEntry, /assigned_class/);
  assert.match(scoreEntry, /if \(!isTeacher \|\| !selClass\) return;/);
  assert.match(scoreEntry, /class_name: selClass/);
  assert.match(scoreEntry, /setSelClass\(value\); if \(isTeacher\)/);
  assert.match(remarks, /scope: 'attendance'/);
  assert.match(remarks, /allStudents\.filter\(\(student: any\) => classTeacherClasses\.has\(student\.class_name\)\)/);
});

test('teacher term and session reports provide period selection and retain view-only policy', () => {
  const term = read('mobile/src/screens/MyResultsScreen.tsx');
  const session = read('mobile/src/screens/SessionReportScreen.tsx');
  for (const src of [term, session]) {
    assert.match(src, /canPrintOrExportReports\(user\?\.role\)/);
    assert.match(src, /if \(!canPrintExport\) return;/);
    assert.doesNotMatch(src, /assigned_class/);
  }
  assert.match(term, /Reporting Term/);
  assert.match(term, /term_id=\$\{termId\}/);
  assert.match(term, /s\.teacher_remark/);
  assert.match(read('mobile/src/screens/StudentDetailScreen.tsx'), /s\.teacher_remark/);
  assert.match(session, /Reporting Session/);
  assert.match(session, /academic_year=\$\{encodeURIComponent\(requestedYear\)\}/);
});
