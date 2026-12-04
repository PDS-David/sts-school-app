import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { getTeacherRosterClassNames, groupTeacherRoster, progressionTargets } from '../../mobile/src/utils/teacherRoster.ts';

test('teacher roster groups students under every approved class, including empty classes', () => {
  const classes = getTeacherRosterClassNames({ classes: [
    { name: 'Primary 4' }, { name: 'Primary 5' }, { name: 'Primary 4' }, { name: '  ' },
  ] });
  const grouped = groupTeacherRoster(classes, [
    { id: '2', full_name: 'Zara Student', admission_number: 'P0042', class_name: 'Primary 4' },
    { id: '1', full_name: 'Ayo Student', admission_number: 'P0011', class_name: 'Primary 4' },
    { id: '3', full_name: 'Hidden Student', admission_number: 'X0001', class_name: 'Secondary 1' },
  ]);
  assert.deepEqual(grouped, [
    { name: 'Primary 4', students: [
      { id: '1', full_name: 'Ayo Student', admission_number: 'P0011', class_name: 'Primary 4' },
      { id: '2', full_name: 'Zara Student', admission_number: 'P0042', class_name: 'Primary 4' },
    ] },
    { name: 'Primary 5', students: [] },
  ]);
});

test('progression preview derives only adjacent configured classes', () => {
  assert.deepEqual(progressionTargets(['Primary 2', 'Primary 3', 'Primary 4'], 'Primary 3'), {
    previousClass: 'Primary 2', nextClass: 'Primary 4',
  });
  assert.deepEqual(progressionTargets(['Primary 2', 'Primary 3'], 'Unknown'), {
    previousClass: null, nextClass: null,
  });
});

test('dashboard and Reports use the shared approved roster and individual student record route', () => {
  const dashboard = readFileSync('mobile/src/screens/teacher/TeacherDashboardHomeScreen.tsx', 'utf8');
  const roster = readFileSync('mobile/src/components/TeacherRosterList.tsx', 'utf8');
  const detail = readFileSync('mobile/src/screens/teacher/TeacherStudentRecordScreen.tsx', 'utf8');
  const navigation = readFileSync('mobile/src/navigation/TeacherTabs.tsx', 'utf8');

  assert.match(dashboard, /TeacherRosterList/);
  assert.match(roster, /api\.get\('\/academic\/classes'\)/);
  assert.match(roster, /api\.get\('\/students'\)/);
  assert.match(detail, /\/students\/\$\{studentId\}\/progression-options/);
  assert.match(detail, /report\?\.report_scope === 'class_teacher'/);
  assert.doesNotMatch(detail, /user\?\.assigned_class/);
  assert.match(dashboard, /<Modal/);
  assert.match(dashboard, /<TeacherStudentRecordScreen/);
  assert.match(dashboard, /setSelectedStudentId\(student\.id\)/);
  assert.match(navigation, /name="TeacherStudentRecord" component={TeacherStudentRecordScreen}/);
  assert.match(navigation, /TeacherStudentRecordScreen from/);
});

test('student record exposes existing record-entry workflows and confirmed progression actions', () => {
  const detail = readFileSync('mobile/src/screens/teacher/TeacherStudentRecordScreen.tsx', 'utf8');
  for (const screen of ['ScoreEntry', 'SubjectRemarks', 'Attendance', 'ReportRemarks']) {
    assert.ok(detail.includes(`navigate('${screen}'`), `expected navigation to ${screen}`);
  }
  for (const action of ['promote', 'demote', 'retain']) assert.ok(detail.includes(action));
  assert.match(detail, /expected_class_name: progression\.current_class/);
  assert.match(detail, /ConfirmDialog/);
  const scoreEntry = readFileSync('mobile/src/screens/ScoreEntryScreen.tsx', 'utf8');
  const attendance = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  const subjectRemarks = readFileSync('mobile/src/screens/teacher/SubjectRemarksScreen.tsx', 'utf8');
  const reportRemarks = readFileSync('mobile/src/screens/teacher/ReportRemarksScreen.tsx', 'utf8');
  const students = readFileSync('mobile/src/screens/StudentsScreen.tsx', 'utf8');
  assert.match(students, /navigate\('TeacherStudentRecord', \{ studentId: s\.id \}\)/);
  for (const source of [scoreEntry, attendance, subjectRemarks, reportRemarks]) {
    assert.match(source, /route\?\.params\?\.studentId/);
    assert.match(source, /route\?\.params\?\.className/);
  }
  assert.match(scoreEntry, /scopedStudents\.map/);
  assert.match(subjectRemarks, /row\.student_id === selectedStudentId/);
  assert.match(attendance, /s\.id === selectedStudentId/);
  assert.match(reportRemarks, /requestedStudentId/);
});
