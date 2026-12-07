const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');

test('teacher record screens expose a recovery flyout with task-specific next steps', () => {
  const ui = read('mobile', 'src', 'components', 'UI.tsx');
  assert.match(ui, /export function ActionableError/);
  assert.match(ui, /Modal visible=\{visible\}/);
  assert.match(ui, /What can I do to fix this\?/);
  for (const context of ['subjects', 'scores', 'attendance', 'remarks', 'student-record']) {
    assert.match(ui, new RegExp(context.replace('-', '\\-')));
  }
  assert.match(ui, /Ask the school administrator to check your teacher role, school, class/);
  assert.match(ui, /Do not repeatedly submit a save whose result is uncertain/);
});

test('teacher workflow errors offer task-specific recovery and a safe retry action', () => {
  const screens = [
    ['mobile', 'src', 'screens', 'teacher', 'TeacherSubjectsScreen.tsx'],
    ['mobile', 'src', 'screens', 'ScoreEntryScreen.tsx'],
    ['mobile', 'src', 'screens', 'AttendanceScreen.tsx'],
    ['mobile', 'src', 'screens', 'teacher', 'SubjectRemarksScreen.tsx'],
    ['mobile', 'src', 'screens', 'teacher', 'TeacherStudentRecordScreen.tsx'],
  ];
  for (const file of screens) {
    const source = read(...file);
    assert.match(source, /ActionableError/);
    assert.match(source, /onRetry=/);
  }
});
