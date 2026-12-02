import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const source = readFileSync(resolve(process.cwd(), 'backend/src/routes/scores.ts'), 'utf8');

// T-003A-02: teacher access derives from approved teacher_assignments via the central service.
test('teachers can access only active report-roster students in classes they hold an approved assignment for', () => {
  assert.match(source, /loadTeacherGrants\(poolDb, user\.id, user\.school_code\)/);
  assert.match(source, /const allowedClasses = grants \? accessibleClasses\(grants\) : \[\]/);
  assert.match(source, /rrm\.class_name=ANY\(\$2::text\[\]\) AND s\.school_code=\$3 AND s\.deleted_at IS NULL/);
});

test('term and session reports restrict teachers to their approved subject scope', () => {
  // Term report: the (class, subject) scope predicate is built from the teacher's approved grants.
  assert.match(source, /COALESCE\(sc\.class_name, \$1\)', 'sc\.subject_id'/);
  // Session report: explicit subject list plus the same class/subject predicate.
  assert.match(source, /\(\$4::int\[\] IS NULL OR sc\.subject_id=ANY\(\$4::int\[\]\)\)/);
  assert.match(source, /COALESCE\(sc\.class_name, \$5\)', 'sc\.subject_id'/);
  assert.match(source, /teacherScoreScopeSql\(teacherScope\.grants/);
});

test('subject-only teachers do not receive class-level data (attendance, class record, rank, size)', () => {
  assert.match(source, /const isSubjectTeacher = !!teacherScope && !teacherScope\.classTeacher/);
  assert.match(source, /isSubjectTeacher \? \{ rows: \[\] as Array<\{ days_present: number \| null \}> \}/);
  assert.match(source, /sessionSubjectOnly \? \{ rows: \[\] as Array<\{ days_present: number \| null \}> \}/);
});

test('legacy teacher fields and tables are never an authorisation source in score routes', () => {
  const code = source.split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
  for (const legacy of ['assigned_class', 'assigned_class_names', 'assigned_subject_ids', 'teacher_subjects', 'teacher_class_subjects', 'assignedTeacherClasses', 'assignedTeacherSubjectsForClass']) {
    assert.ok(!code.includes(legacy), `scores.ts must not reference ${legacy}`);
  }
});
