import type { PoolClient } from 'pg';

export class TeacherAssignmentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TeacherAssignmentValidationError';
  }
}

export function normalizeTeacherSubjectIds(value: unknown): number[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new TeacherAssignmentValidationError('assigned_subject_ids must be an array of subject IDs.');
  }
  if (value.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    throw new TeacherAssignmentValidationError('Every assigned_subject_id must be a positive integer.');
  }
  return [...new Set(value as number[])];
}

export async function validateTeacherAssignments(
  client: PoolClient,
  schoolCode: string | null | undefined,
  assignedClass: string | null | undefined,
  subjectIds: number[],
): Promise<void> {
  if (typeof schoolCode !== 'string' || !schoolCode.trim()) {
    throw new TeacherAssignmentValidationError('A teacher must be assigned to a school.');
  }
  if (schoolCode !== schoolCode.trim()) {
    throw new TeacherAssignmentValidationError('The teacher school code must not contain surrounding whitespace.');
  }
  if (assignedClass !== null && assignedClass !== undefined && typeof assignedClass !== 'string') {
    throw new TeacherAssignmentValidationError('The assigned class must be text.');
  }
  if (typeof assignedClass === 'string' && assignedClass !== assignedClass.trim()) {
    throw new TeacherAssignmentValidationError('The assigned class must not contain surrounding whitespace.');
  }

  const { rows: schools } = await client.query('SELECT 1 FROM schools WHERE code=$1', [schoolCode]);
  if (!schools.length) throw new TeacherAssignmentValidationError('The selected teacher school does not exist.');

  if (assignedClass?.trim()) {
    const { rows: classes } = await client.query(
      'SELECT 1 FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, assignedClass],
    );
    if (!classes.length) throw new TeacherAssignmentValidationError('The assigned class does not belong to the selected school.');
  }

  if (subjectIds.length) {
    const { rows: subjects } = await client.query(
      'SELECT id FROM subjects WHERE school_code=$1 AND id=ANY($2::int[])', [schoolCode, subjectIds],
    );
    if (subjects.length !== subjectIds.length) {
      throw new TeacherAssignmentValidationError('Every assigned subject must belong to the selected school.');
    }
  }
}

/**
 * Rebuild the live central grants from the administrator-maintained allocation
 * records while still inside the provisioning transaction. Legacy tables remain
 * for older clients, but are never the authorization source.
 */
export async function synchronizeAdminTeacherAssignments(
  client: PoolClient,
  userId: string,
  decidedBy: string | null,
): Promise<void> {
  const { rows: users } = await client.query(
    'SELECT role,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review FROM users WHERE id=$1 FOR UPDATE',
    [userId],
  );
  const user = users[0];
  if (!user) throw new TeacherAssignmentValidationError('Teacher account not found while synchronizing assignments.');

  await client.query(
    `DELETE FROM teacher_assignments
      WHERE user_id=$1 AND status IN ('pending','approved','review_required')`,
    [userId],
  );
  if (user.role !== 'teacher') return;

  const status = user.pending_admin_review ? 'pending' : user.is_active ? 'approved' : 'inactive';
  const schoolCode = user.school_code;
  if (!schoolCode) throw new TeacherAssignmentValidationError('A teacher must be assigned to a school.');

  const { rows: grants } = await client.query(
    `SELECT c.id AS class_id,c.name AS class_name,tcs.subject_id
       FROM teacher_class_subjects tcs
       JOIN classes c ON c.id=tcs.class_id
      WHERE tcs.user_id=$1 AND c.school_code=$2
      ORDER BY c.id,tcs.subject_id`,
    [userId, schoolCode],
  );

  if (user.assigned_class) {
    // An additional class with an explicit subject matrix is a subject-teacher
    // allocation; an additional class without a matrix remains class-teacher
    // authority (the established multi-class class-teacher workflow).
    const subjectOnlyClasses = new Set(grants.map((grant: any) => grant.class_name));
    const classTeacherNames = [...new Set([
      user.assigned_class,
      ...(user.assigned_class_names ?? []).filter((name: string) => !subjectOnlyClasses.has(name)),
    ])];
    await client.query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,decided_by,decided_at)
       SELECT $1,$2,c.id,'class_teacher',NULL,$3,'admin',$4,
              CASE WHEN $3='approved' THEN now() ELSE NULL END
         FROM classes c WHERE c.school_code=$2 AND c.name=ANY($5::text[])`,
      [userId, schoolCode, status, decidedBy, classTeacherNames],
    );
  }
  for (const grant of grants) {
    await client.query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,decided_by,decided_at)
       VALUES($1,$2,$3,'subject_teacher',$4,$5,'admin',$6,
              CASE WHEN $5='approved' THEN now() ELSE NULL END)`,
      [userId, schoolCode, grant.class_id, grant.subject_id, status, decidedBy],
    );
  }
}

/**
 * Approval gate (audit D3): a pending teacher may only be approved when the
 * role-appropriate allocation is present and valid. Must run in the same
 * transaction that locks the user row and clears the pending flag.
 */
export async function assertTeacherReadyForApproval(
  client: PoolClient,
  userId: string,
  schoolCode: string | null | undefined,
  assignedClass: string | null | undefined,
  assignedClassNames: string[] | null | undefined,
): Promise<void> {
  if (assignedClass?.trim()) {
    await validateTeacherAssignments(client, schoolCode, assignedClass, []);
    return;
  }

  const classNames = [...new Set((assignedClassNames ?? []).map((name) => name))];
  const { rows: subjectRows } = await client.query('SELECT subject_id FROM teacher_subjects WHERE user_id=$1', [userId]);
  const subjectIds = subjectRows.map((row) => Number(row.subject_id));
  if (!classNames.length || !subjectIds.length) {
    throw new TeacherAssignmentValidationError('A subject teacher must have at least one assigned class and one assigned subject before approval.');
  }

  await validateTeacherAssignments(client, schoolCode, null, subjectIds);
  const { rows: classRows } = await client.query(
    'SELECT name FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', [schoolCode, classNames],
  );
  if (classRows.length !== classNames.length) {
    throw new TeacherAssignmentValidationError('Every assigned class must belong to the selected school before approval.');
  }

  const { rows: grants } = await client.query(
    `SELECT count(*)::int AS n
       FROM teacher_class_subjects tcs
       JOIN classes c ON c.id=tcs.class_id
       JOIN teacher_subjects ts ON ts.user_id=tcs.user_id AND ts.subject_id=tcs.subject_id
      WHERE tcs.user_id=$1 AND c.school_code=$2 AND c.name=ANY($3::text[])`,
    [userId, schoolCode, classNames],
  );
  if (!grants[0]?.n) {
    throw new TeacherAssignmentValidationError('A subject teacher must have at least one valid class/subject assignment before approval.');
  }
}
