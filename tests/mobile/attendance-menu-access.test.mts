/**
 * The Teacher Attendance menu and route follow APPROVED class-teacher assignments (as returned by
 * GET /academic/classes?scope=attendance), never the legacy users.assigned_class field.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attendanceClassesFrom, canTakeAttendance, ATTENDANCE_ACCESS_LOADING } from '../../mobile/src/utils/attendanceAccess.ts';
import { attendanceSelectionKey, buildAttendanceForm } from '../../mobile/src/utils/attendance.ts';

const ready = (payload: unknown) => ({ status: 'ready' as const, classes: attendanceClassesFrom(payload) });

test('an approved class teacher gets Attendance', () => {
  assert.equal(canTakeAttendance(ready({ classes: [{ id: 1, name: 'JSS 1' }] })), true);
});

test('a teacher approved for several classes gets Attendance with every authorised class, once each', () => {
  const state = ready({ classes: [{ id: 3, name: 'JSS 2' }, { id: 1, name: 'JSS 1' }, { id: 9, name: 'JSS 2' }, { id: 4, name: ' Primary 5 ' }] });
  assert.equal(canTakeAttendance(state), true);
  assert.deepEqual(state.classes, ['JSS 1', 'JSS 2', 'Primary 5']);
});

test('a subject-only teacher, or one with no approved assignment, does not get Attendance', () => {
  assert.equal(canTakeAttendance(ready({ classes: [] })), false);
  assert.equal(canTakeAttendance(ready({})), false);
  assert.equal(canTakeAttendance(ready(null)), false);
});

test('nothing is offered while the answer is unknown or could not be loaded', () => {
  assert.equal(canTakeAttendance(ATTENDANCE_ACCESS_LOADING), false);
  assert.equal(canTakeAttendance({ status: 'error', classes: [] }), false);
  assert.equal(canTakeAttendance({ status: 'error', classes: ['JSS 1'] }), false);
});

test('malformed rows are ignored rather than trusted', () => {
  assert.deepEqual(attendanceClassesFrom({ classes: [null, {}, { name: 5 }, { name: '' }, { name: 'SS 1' }] }), ['SS 1']);
});

test('class switching: values are bound to the selected class and never shown under another', () => {
  const jss1 = attendanceSelectionKey('sch', 'JSS 1', 1);
  const jss2 = attendanceSelectionKey('sch', 'JSS 2', 1);
  assert.notEqual(jss1, jss2);
  const a = buildAttendanceForm([{ id: 's1', full_name: 'Ada' }], [{ student_id: 's1', days_present: 40 }, { student_id: 's2', days_present: 12 }]);
  const b = buildAttendanceForm([{ id: 's2', full_name: 'Bayo' }], [{ student_id: 's1', days_present: 40 }, { student_id: 's2', days_present: 12 }]);
  assert.deepEqual(a, { s1: '40' });
  assert.deepEqual(b, { s2: '12' });
});

test('wiring: the menu and route use the approved-assignment lookup, not assigned_class', () => {
  const tabs = readFileSync('mobile/src/navigation/TeacherTabs.tsx', 'utf8');
  const menu = readFileSync('mobile/src/screens/teacher/TeacherClassesScreen.tsx', 'utf8');
  const attendanceRoute = tabs.split('\n').find(line => line.includes('name="Attendance"'))!;
  assert.ok(attendanceRoute.includes('canTakeAttendance &&') && !attendanceRoute.includes('subjectTeacher') && !attendanceRoute.includes('assigned_class'));
  assert.ok(tabs.includes('<AttendanceAccessProvider>'), 'route and menu share one lookup');
  assert.ok(menu.includes("item.screen === 'Attendance' ? attendanceAccess.canTakeAttendance"));
  const provider = readFileSync('mobile/src/components/AttendanceAccess.tsx', 'utf8');
  assert.ok(provider.includes("scope: 'attendance'") && !provider.includes('assigned_class'));
});

test('wiring: Promote and every other navigation permission keep their existing rule', () => {
  const tabs = readFileSync('mobile/src/navigation/TeacherTabs.tsx', 'utf8');
  const menu = readFileSync('mobile/src/screens/teacher/TeacherClassesScreen.tsx', 'utf8');
  const gated = (name: string) => tabs.split('\n').find(line => line.includes(`name="${name}"`))!;
  for (const name of ['StudentDetail', 'MyResults', 'SessionReport', 'AddStudent', 'ReportRemarks', 'PromoteStudents']) {
    assert.ok(gated(name).includes('{!subjectTeacher &&'), `${name} is still gated by its existing rule`);
  }
  assert.ok(!gated('ScoreEntry').includes('&&') && !gated('Students').includes('&&'), 'score entry and roster stay open to every teacher');
  assert.ok(menu.includes("const subjectTeacher = !!user && user.role === 'teacher' && !user.assigned_class;"));
  // The legacy sub-menu for subject-only teachers is untouched: it may list roster/score entry (and, with #1147,
  // subject remarks) but never Promote, Report Remarks, Add Student or Attendance.
  const legacy = menu.split('\n').find(line => line.includes('const visibleItems = subjectTeacher ?'))!;
  assert.ok(legacy.includes("item.screen === 'Students'") && legacy.includes("item.screen === 'ScoreEntry'") && legacy.endsWith(': ITEMS;'));
  for (const hidden of ['PromoteStudents', 'ReportRemarks', 'AddStudent', 'Attendance']) assert.ok(!legacy.includes(hidden), `${hidden} is not in the legacy subject-teacher menu`);
  assert.ok(menu.includes('visibleItems.includes(item)'), 'every non-attendance entry still follows the existing filter');
});

test('wiring: the Attendance screen lists only approved classes and reloads the roster on class change', () => {
  const screen = readFileSync('mobile/src/screens/AttendanceScreen.tsx', 'utf8');
  assert.ok(screen.includes("scope: 'attendance'"));
  assert.ok(screen.includes('onValueChange={setSelClass}'));
  assert.ok(screen.includes("params: { school_code: effectiveSchoolCode ?? undefined, class_name: selClass }"));
  assert.ok(screen.includes("setRosterKey('');") && screen.includes("setLoadedKey('');"), 'a class change clears the previous class values');
});


test('access revalidates fail-closed on refresh and app foreground after assignment changes', () => {
  const provider = readFileSync('mobile/src/components/AttendanceAccess.tsx', 'utf8');
  assert.ok(provider.includes('setState(ATTENDANCE_ACCESS_LOADING)'), 'hide Attendance while current server authority is rechecked');
  assert.ok(provider.includes("AppState.addEventListener('change'"), 'refresh when the app returns to foreground');
  assert.ok(provider.includes("setState({ status: 'error', classes: [] })"), 'a failed refresh must not retain stale approved classes');
  assert.ok(!provider.includes("setState(prev => (prev.status === 'ready'"), 'never keep a previous ready grant after refresh failure');
});
