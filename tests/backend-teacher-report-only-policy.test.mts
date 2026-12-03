import assert from 'node:assert/strict';
import test from 'node:test';
import { hasPerm } from '../backend/src/utils/rbac.js';
import { resolveStudentRosterScope } from '../backend/src/utils/studentRosterScope.js';
import type { TeacherGrants } from '../backend/src/utils/teacherAuthorization.js';

// T-003A-03: roster scope derives only from approved teacher_assignments (TeacherGrants); the legacy
// assigned_class / assigned_class_names fields on the user never widen or grant it.
const grantsFor = (classTeacher: string[], subjectGrants: Record<string, number[]> = {}): TeacherGrants =>
  ({ schoolCode: 'primary', classTeacherClasses: classTeacher, subjectGrants });

test('teacher role can maintain assigned physical-class reports and execute approved student outcomes, but not online learning or administration', () => {
  for (const permission of [
    'students.read', 'students.write',
    'grades.read', 'grades.write',
    'attendance.read', 'attendance.write',
    'classRecord.read', 'classRecord.write',
    'messages.read', 'messages.write',
  ]) {
    assert.equal(hasPerm('teacher', permission), true, `teacher must have ${permission}`);
  }
  for (const permission of [
    'grades.export',
    'materials.read', 'materials.write',
    'topics.read', 'topics.write',
    'weeklyEfforts.read', 'weeklyEfforts.write', 'weeklyEfforts.feedback',
    'questions.write', 'assessments.create',
    'aiResults.read', 'aiGrading.override',
    'terms.write', 'classLocks.write',
  ]) {
    assert.equal(hasPerm('teacher', permission), false, `teacher must not have ${permission}`);
  }
});

test('teacher roster is fixed to the approved physical class', () => {
  const teacher = {
    id: 'teacher-1',
    username: 'class-teacher',
    role: 'teacher' as const,
    school_code: 'primary',
    assigned_class: 'Primary4',
    assigned_subject_ids: [],
  };
  const grants = grantsFor(['Primary4']);
  assert.deepEqual(resolveStudentRosterScope(teacher, {}, grants), {
    schoolCode: 'primary',
    className: 'Primary4',
  });
  assert.deepEqual(resolveStudentRosterScope(teacher, { class_name: 'Primary4' }, grants), {
    schoolCode: 'primary',
    className: 'Primary4',
  });
  assert.deepEqual(resolveStudentRosterScope(teacher, { class_name: 'Primary5' }, grants), {
    status: 403,
    error: 'You can only browse students in your assigned physical classes.',
  });
});

test('teacher without an approved assignment cannot browse a school-wide roster', () => {
  const teacher = {
    id: 'teacher-2',
    username: 'subject-teacher',
    role: 'teacher' as const,
    school_code: 'primary',
    assigned_class: null,
    assigned_subject_ids: [1],
  };
  const expected = {
    status: 403,
    error: 'Report access requires a teacher account with an approved class assignment. Contact the school administrator.',
  };
  assert.deepEqual(resolveStudentRosterScope(teacher, {}), expected);
  assert.deepEqual(resolveStudentRosterScope(teacher, { class_name: 'Primary4' }), expected);
  assert.deepEqual(resolveStudentRosterScope(teacher, { class_name: 'Primary4' }, grantsFor([])), expected);
});


test('report ranking uses physical roster placement for legacy score rows and counts the whole class', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const source = readFileSync(resolve(process.cwd(), 'backend/src/routes/scores.ts'), 'utf8');

  assert.equal((source.match(/LEFT JOIN report_roster_memberships rrm2/g) ?? []).length, 3,
    'class average, highest score and subject position must use the physical roster');
  assert.match(source, /COALESCE\(s2\.class_name, rrm2\.class_name, st2\.class_name\)/);
  assert.match(source, /COALESCE\\(sc\\.class_name,rrm3\\.class_name,st3\\.class_name\\)=\\$1/,
    'historical class totals use the score snapshot, then active physical roster, then current class');
  assert.match(source, /st3\\.school_code=\\$3 AND st3\\.deleted_at IS NULL/,
    'the report cohort stays inside the student school and excludes deleted students');
  assert.match(source, /rrm3\\.status='active'/,
    'only active physical roster memberships establish current report placement');
  assert.match(source, /sx\\.term_id=\\$2 AND sx\\.class_name=\\$1/,
    'historical cohort inclusion is limited to the requested term and score class');
  assert.match(source, /COUNT\(\*\)::int AS class_size/);
  assert.match(source, /COALESCE\(rrm\.class_name,s\.class_name\) AS class_name/);
  assert.match(source, /ORDER BY COALESCE\(rrm\.class_name,s\.class_name\), s\.full_name, sub\.name/);
});

test('class teacher can browse the combined roster for two approved classes and select either one', () => {
  const teacher = {
    id: 'teacher-multi',
    username: 'class-teacher-multi',
    role: 'teacher' as const,
    school_code: 'primary',
    assigned_class: 'Primary4',
    assigned_class_names: ['Primary5'],
    assigned_subject_ids: [],
  };
  const grants = grantsFor(['Primary4', 'Primary5']);
  assert.deepEqual(resolveStudentRosterScope(teacher, {}, grants), { schoolCode: 'primary', className: null });
  assert.deepEqual(resolveStudentRosterScope(teacher, { class_name: 'Primary5' }, grants), { schoolCode: 'primary', className: 'Primary5' });
});
