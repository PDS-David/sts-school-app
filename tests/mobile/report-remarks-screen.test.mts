import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const screen = readFileSync('mobile/src/screens/teacher/ReportRemarksScreen.tsx', 'utf8');

test('report remarks screen lists only classes where the teacher is an approved class teacher', () => {
  // The backend returns class-teacher classes only for scope=attendance; subject-only classes would
  // 404 on load and 403 on save, so the screen must not offer their students.
  assert.ok(screen.includes("api.get('/academic/classes', { params: { scope: 'attendance' } })"));
  assert.ok(screen.includes('classTeacherClasses.has(String(student.class_name'));
});

test('report remarks screen saves only the class-teacher remark and keeps the principal remark read-only', () => {
  const putCall = screen.slice(screen.indexOf("api.put('/attendance/class-records'"));
  const body = putCall.slice(0, putCall.indexOf('});'));
  assert.ok(body.includes('class_teacher_remark: classTeacherRemark'));
  assert.ok(!body.includes('admin_remark'));
  assert.ok(screen.includes('editable={false}'));
});

test('report remarks screen loads the record for the selected student and term', () => {
  assert.ok(screen.includes('`/attendance/class-records/${studentId}/${termId}`'));
  assert.ok(screen.includes('if (cancelled) return;'));
});
