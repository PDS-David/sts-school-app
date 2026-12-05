import type { PoolClient } from 'pg';
export class TeacherAssignmentValidationError extends Error { constructor(message: string) { super(message); this.name = 'TeacherAssignmentValidationError'; } }
export function normalizeTeacherSubjectIds(value: unknown): number[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new TeacherAssignmentValidationError('assigned_subject_ids must be an array of subject IDs.');
  if (value.some((id) => !Number.isSafeInteger(id) || id <= 0)) throw new TeacherAssignmentValidationError('Every assigned_subject_id must be a positive integer.');
  return [...new Set(value as number[])];
}
export async function validateTeacherAssignments(client: PoolClient, schoolCode: string | null | undefined, assignedClass: string | null | undefined, subjectIds: number[]): Promise<void> {
  if (typeof schoolCode !== 'string' || !schoolCode.trim()) throw new TeacherAssignmentValidationError('A teacher must be assigned to a school.');
  if (schoolCode !== schoolCode.trim()) throw new TeacherAssignmentValidationError('The teacher school code must not contain surrounding whitespace.');
  if (assignedClass !== null && assignedClass !== undefined && typeof assignedClass !== 'string') throw new TeacherAssignmentValidationError('The assigned class must be text.');
  if (typeof assignedClass === 'string' && assignedClass !== assignedClass.trim()) throw new TeacherAssignmentValidationError('The assigned class must not contain surrounding whitespace.');
  if (assignedClass?.trim() && subjectIds.length) throw new TeacherAssignmentValidationError('A teacher account must be either a class teacher or a subject teacher, never both.');
  const schools = await client.query('SELECT 1 FROM schools WHERE code=$1', [schoolCode]);
  if (!schools.rows.length) throw new TeacherAssignmentValidationError('The selected teacher school does not exist.');
  if (assignedClass?.trim()) {
    const classes = await client.query('SELECT 1 FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, assignedClass]);
    if (!classes.rows.length) throw new TeacherAssignmentValidationError('The assigned class does not belong to the selected school.');
  }
  if (subjectIds.length) {
    const subjects = await client.query('SELECT id FROM subjects WHERE school_code=$1 AND id=ANY($2::int[])', [schoolCode, subjectIds]);
    if (subjects.rows.length !== subjectIds.length) throw new TeacherAssignmentValidationError('Every assigned subject must belong to the selected school.');
  }
}
/** Add missing grants without deleting history; demote only legacy-backed rows that fail explicit verification/scope rules. */
export async function synchronizeAdminTeacherAssignments(client: PoolClient, userId: string, decidedBy: string | null, mode: 'admin_allocation' | 'registration_approval' = 'admin_allocation'): Promise<void> {
  const users = await client.query('SELECT role,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review FROM users WHERE id=$1 FOR UPDATE', [userId]);
  const user = users.rows[0];
  if (!user) throw new TeacherAssignmentValidationError('Teacher account not found while synchronizing assignments.');
  if (user.role !== 'teacher') return;
  const schoolCode = user.school_code;
  if (!schoolCode) throw new TeacherAssignmentValidationError('A teacher must be assigned to a school.');
  const baseStatus = user.pending_admin_review ? 'pending' : user.is_active ? 'approved' : 'inactive';
  const anchor = user.assigned_class || null;
  const extras = [...new Set((user.assigned_class_names ?? []).filter((n: string) => n && n !== anchor))];
  const names = [...new Set([...(anchor ? [anchor] : []), ...extras])];
  if (names.length) {
    const classes = await client.query('SELECT name FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', [schoolCode, names]);
    if (classes.rows.length !== names.length) throw new TeacherAssignmentValidationError('Every assigned class must belong to the selected school before assignments can be synchronized.');
  }
  const invalidSubjects = await client.query(
    "SELECT ts.subject_id FROM teacher_subjects ts LEFT JOIN subjects s ON s.id=ts.subject_id WHERE ts.user_id=$1 AND (s.id IS NULL OR s.school_code<>$2)",
    [userId, schoolCode],
  );
  if (invalidSubjects.rows.length) throw new TeacherAssignmentValidationError('A teacher subject allocation is missing or belongs to another school.');
  const invalid = await client.query("SELECT tcs.class_id,tcs.subject_id FROM teacher_class_subjects tcs LEFT JOIN classes c ON c.id=tcs.class_id LEFT JOIN subjects s ON s.id=tcs.subject_id WHERE tcs.user_id=$1 AND (c.id IS NULL OR s.id IS NULL OR c.school_code<>$2 OR s.school_code<>$2)", [userId, schoolCode]);
  if (invalid.rows.length) throw new TeacherAssignmentValidationError('A class/subject assignment is missing or belongs to another school.');
  const subjectAllocationCount = await client.query(
    'SELECT (SELECT count(*)::int FROM teacher_subjects WHERE user_id=$1) + (SELECT count(*)::int FROM teacher_class_subjects WHERE user_id=$1) AS n',
    [userId],
  );
  if (anchor && Number(subjectAllocationCount.rows[0]?.n ?? 0) > 0) {
    throw new TeacherAssignmentValidationError('A teacher account must be either a class teacher or a subject teacher, never both.');
  }
  const existingRoles = await client.query(
    "SELECT DISTINCT role FROM teacher_assignments WHERE user_id=$1 AND status IN ('pending','approved','review_required')",
    [userId],
  );
  const desiredRole = anchor ? 'class_teacher' : subjectAllocationCount.rows[0]?.n ? 'subject_teacher' : null;
  if (existingRoles.rows.length > 1 || (desiredRole && existingRoles.rows.some((row: any) => row.role !== desiredRole))) {
    throw new TeacherAssignmentValidationError('A teacher account must be either a class teacher or a subject teacher, never both.');
  }
  if (!anchor && names.length && !invalidSubjects.rows.length) {
    const subjectCount = await client.query('SELECT count(*)::int AS n FROM teacher_subjects WHERE user_id=$1', [userId]);
    if (Number(subjectCount.rows[0]?.n ?? 0) === 0) throw new TeacherAssignmentValidationError('A subject teacher must have at least one subject and class allocation.');
  }
  if (anchor) {
    // The anchor class is the one class-teacher identity explicitly selected by
    // the administrator. Registration approval materializes it as pending;
    // only the approval transaction later records the decision.
    await client.query(
      `INSERT INTO teacher_assignments
         (user_id,school_code,class_id,role,subject_id,status,origin,decided_by,decided_at,legacy_ref)
       SELECT $1,$2,c.id,'class_teacher',NULL,$3,
              CASE WHEN $5='admin_allocation' THEN 'admin' ELSE 'legacy_backfill' END,
              CASE WHEN $3='approved' AND $5='admin_allocation' THEN $6::uuid ELSE NULL END,
              CASE WHEN $3='approved' AND $5='admin_allocation' THEN clock_timestamp() ELSE NULL END,
              jsonb_build_object('source','users.assigned_class','class_name',c.name)
                || CASE WHEN $3='approved' AND $5='admin_allocation'
                        THEN jsonb_build_object('explicit_admin_approval',true,'approved_by',($6::uuid)::text)
                        ELSE '{}'::jsonb END
         FROM classes c
        WHERE c.school_code=$2 AND c.name=$4
          AND NOT EXISTS (SELECT 1 FROM teacher_assignments ta
                           WHERE ta.user_id=$1 AND ta.class_id=c.id AND ta.role='class_teacher' AND (ta.status IN ('pending','approved','review_required') OR ta.legacy_ref->>'explicitly_revoked'='true'))`,
      [userId, schoolCode, baseStatus, anchor, mode, decidedBy],
    );
  }
  if (anchor && extras.length) {
    // Additional classes selected through administrator create/edit are explicit
    // allocations. They follow the account state; legacy backfill and registration
    // approval remain review-only. Never auto-promote a duplicate-owner conflict.
    const adminAllocated = mode === 'admin_allocation' && baseStatus !== 'inactive';
    if (adminAllocated) {
      await client.query(
        `UPDATE teacher_assignments ta
            SET status=$4,review_note=NULL,origin='admin',
                decided_by=CASE WHEN $4='approved' THEN $5::uuid ELSE NULL END,
                decided_at=CASE WHEN $4='approved' THEN clock_timestamp() ELSE NULL END,
                updated_at=clock_timestamp()
           FROM classes c
          WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.class_id=c.id AND c.name=ANY($3::text[])
            AND ta.role='class_teacher' AND ta.status='review_required' AND ta.review_note='LEGACY_ADDITIONAL_CLASS'`,
        [userId, schoolCode, extras, baseStatus, decidedBy],
      );
      await client.query(
        `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,decided_by,decided_at,legacy_ref)
         SELECT $1,$2,c.id,'class_teacher',NULL,$4,'admin',
                CASE WHEN $4='approved' THEN $5::uuid ELSE NULL END,
                CASE WHEN $4='approved' THEN clock_timestamp() ELSE NULL END,
                jsonb_build_object('source','users.assigned_class_names','class_name',c.name)
           FROM classes c
          WHERE c.school_code=$2 AND c.name=ANY($3::text[])
            AND NOT EXISTS (SELECT 1 FROM teacher_assignments ta
                             WHERE ta.user_id=$1 AND ta.class_id=c.id AND ta.role='class_teacher'
                               AND (ta.status IN ('pending','approved','review_required')
                                    OR ta.legacy_ref->>'explicitly_revoked'='true'))`,
        [userId, schoolCode, extras, baseStatus, decidedBy],
      );
    } else {
      // Legacy backfill and inactive accounts never receive automatic access.
      await client.query(
        "UPDATE teacher_assignments ta SET status='review_required',review_note='LEGACY_ADDITIONAL_CLASS',updated_at=clock_timestamp() FROM classes c WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.class_id=c.id AND c.name=ANY($3::text[]) AND ta.role='class_teacher' AND ta.status='approved' AND ta.legacy_ref->>'source'='users.assigned_class_names' AND ta.legacy_ref->>'explicit_admin_approval' IS DISTINCT FROM 'true'",
        [userId, schoolCode, extras],
      );
      await client.query(
        "INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin,review_note,legacy_ref) SELECT $1,$2,c.id,'class_teacher',NULL,'review_required','legacy_backfill','LEGACY_ADDITIONAL_CLASS',jsonb_build_object('source','users.assigned_class_names','class_name',c.name) FROM classes c WHERE c.school_code=$2 AND c.name=ANY($3::text[]) AND NOT EXISTS (SELECT 1 FROM teacher_assignments ta WHERE ta.user_id=$1 AND ta.class_id=c.id AND ta.role='class_teacher' AND (ta.status IN ('pending','approved','review_required') OR ta.legacy_ref->>'explicitly_revoked'='true'))",
        [userId, schoolCode, extras],
      );
    }
  }
  // Demote old auto-approved rows backed by NULL-created_by legacy evidence.
  // Keep row identity and historical decision metadata; the review note explains
  // why this grant no longer authorizes reporting.
  await client.query(
    "UPDATE teacher_assignments ta SET status='review_required',review_note='LEGACY_UNVERIFIED_GRANT',updated_at=clock_timestamp() FROM teacher_class_subjects tcs JOIN classes c ON c.id=tcs.class_id WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.class_id=tcs.class_id AND ta.subject_id=tcs.subject_id AND tcs.user_id=ta.user_id AND tcs.created_by IS NULL AND c.school_code=ta.school_code AND ta.role='subject_teacher' AND ta.status='approved' AND ta.legacy_ref->>'source'='teacher_class_subjects' AND ta.legacy_ref->>'explicit_admin_approval' IS DISTINCT FROM 'true'",
    [userId, schoolCode],
  );
  // Legacy backfill did not constrain exact subject grants to the selected
  // class list or teacher subject catalogue. Correct such rows to review_required
  // unless an administrator has since explicitly approved the central identity.
  await client.query(
    "UPDATE teacher_assignments ta SET status='review_required',review_note=CASE WHEN tcs.created_by IS NULL THEN 'LEGACY_UNVERIFIED_GRANT' WHEN c.name<>COALESCE(u.assigned_class,'') AND NOT (c.name=ANY(COALESCE(u.assigned_class_names,ARRAY[]::text[]))) THEN 'LEGACY_UNASSIGNED_CLASS_GRANT' ELSE 'LEGACY_UNASSIGNED_SUBJECT_GRANT' END,updated_at=clock_timestamp() FROM teacher_class_subjects tcs JOIN classes c ON c.id=tcs.class_id JOIN users u ON u.id=tcs.user_id WHERE ta.user_id=$1 AND ta.school_code=$2 AND ta.class_id=tcs.class_id AND ta.subject_id=tcs.subject_id AND ta.role='subject_teacher' AND ta.status='approved' AND ta.legacy_ref->>'source'='teacher_class_subjects' AND ta.legacy_ref->>'explicit_admin_approval' IS DISTINCT FROM 'true' AND tcs.user_id=ta.user_id AND c.school_code=ta.school_code AND NOT (c.name=u.assigned_class AND tcs.created_by IS NOT NULL) AND (tcs.created_by IS NULL OR (c.name<>COALESCE(u.assigned_class,'') AND NOT (c.name=ANY(COALESCE(u.assigned_class_names,ARRAY[]::text[])))) OR NOT EXISTS (SELECT 1 FROM teacher_subjects ts WHERE ts.user_id=tcs.user_id AND ts.subject_id=tcs.subject_id))",
    [userId, schoolCode],
  );
  const grants = await client.query("SELECT c.id AS class_id,c.name AS class_name,tcs.subject_id,tcs.created_by,tcs.created_at,EXISTS (SELECT 1 FROM teacher_subjects ts WHERE ts.user_id=tcs.user_id AND ts.subject_id=tcs.subject_id) AS subject_listed FROM teacher_class_subjects tcs JOIN classes c ON c.id=tcs.class_id JOIN subjects s ON s.id=tcs.subject_id AND s.school_code=c.school_code WHERE tcs.user_id=$1 AND c.school_code=$2 ORDER BY c.id,tcs.subject_id", [userId, schoolCode]);
  for (const grant of grants.rows) {
    const isAnchor = !!anchor && grant.class_name === anchor;
    if (isAnchor && grant.created_by !== null) continue;
    const classListed = isAnchor || extras.includes(grant.class_name);
    const verified = grant.created_by !== null && classListed && grant.subject_listed === true;
    const status = verified ? baseStatus : 'review_required';
    const note = grant.created_by === null ? 'LEGACY_UNVERIFIED_GRANT'
      : !classListed ? 'LEGACY_UNASSIGNED_CLASS_GRANT'
      : !grant.subject_listed ? 'LEGACY_UNASSIGNED_SUBJECT_GRANT' : null;
    await client.query(
      `INSERT INTO teacher_assignments
         (user_id,school_code,class_id,role,subject_id,status,origin,decided_by,decided_at,review_note,legacy_ref)
       SELECT $1,$2,$3::integer,'subject_teacher',$4::integer,$5,
              CASE WHEN $7::uuid IS NOT NULL THEN 'admin' ELSE 'legacy_backfill' END,
              CASE WHEN $5='approved' THEN $7::uuid ELSE NULL END,
              CASE WHEN $5='approved' THEN $8::timestamptz ELSE NULL END,
              $6,
              jsonb_build_object('source','teacher_class_subjects','class_id',$3,'subject_id',$4,
                                 'created_by',$7::uuid,'created_at',$8::timestamptz)
         WHERE NOT EXISTS (SELECT 1 FROM teacher_assignments ta
                            WHERE ta.user_id=$1 AND ta.class_id=$3 AND ta.role='subject_teacher' AND ta.subject_id=$4 AND (ta.status IN ('pending','approved','review_required') OR ta.legacy_ref->>'explicitly_revoked'='true'))`,
      [userId, schoolCode, grant.class_id, grant.subject_id, status, note, grant.created_by, grant.created_at],
    );
  }
}
/** Promote only pending rows that still match the teacher's current explicit, verified allocations. */
export async function approvePendingTeacherAssignments(client: PoolClient, userId: string, decidedBy: string): Promise<void> {
  const users = await client.query('SELECT role,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review FROM users WHERE id=$1 FOR UPDATE', [userId]);
  const user = users.rows[0];
  if (!user || user.role !== 'teacher') return;
  if (!user.is_active || user.pending_admin_review) throw new TeacherAssignmentValidationError('Teacher account must be active and approved before assignment grants can be promoted.');
  await client.query("UPDATE teacher_assignments ta SET status='approved',decided_by=$2,decided_at=clock_timestamp(),updated_at=clock_timestamp() FROM classes c WHERE ta.user_id=$1 AND ta.school_code=$3 AND ta.status='pending' AND ta.role='class_teacher' AND ta.class_id=c.id AND c.school_code=ta.school_code AND c.name=$4", [userId, decidedBy, user.school_code, user.assigned_class]);
  // Additional classes explicitly allocated by an administrator while the account was pending.
  await client.query("UPDATE teacher_assignments ta SET status='approved',decided_by=$2,decided_at=clock_timestamp(),updated_at=clock_timestamp() FROM classes c WHERE ta.user_id=$1 AND ta.school_code=$3 AND ta.status='pending' AND ta.role='class_teacher' AND ta.origin='admin' AND ta.legacy_ref->>'source'='users.assigned_class_names' AND ta.class_id=c.id AND c.school_code=ta.school_code AND c.name=ANY($4::text[]) AND c.name IS DISTINCT FROM $5", [userId, decidedBy, user.school_code, user.assigned_class_names ?? [], user.assigned_class]);
  await client.query("UPDATE teacher_assignments ta SET status='approved',decided_by=$2,decided_at=clock_timestamp(),updated_at=clock_timestamp() FROM teacher_class_subjects tcs JOIN classes c ON c.id=tcs.class_id JOIN subjects s ON s.id=tcs.subject_id AND s.school_code=c.school_code WHERE ta.user_id=$1 AND ta.school_code=$3 AND ta.status='pending' AND ta.role='subject_teacher' AND ta.class_id=tcs.class_id AND ta.subject_id=tcs.subject_id AND tcs.user_id=ta.user_id AND tcs.created_by IS NOT NULL AND c.school_code=ta.school_code AND c.name=ANY(COALESCE((SELECT u.assigned_class_names FROM users u WHERE u.id=ta.user_id),ARRAY[]::text[])) AND EXISTS (SELECT 1 FROM teacher_subjects ts WHERE ts.user_id=tcs.user_id AND ts.subject_id=tcs.subject_id)", [userId, decidedBy, user.school_code]);
}
/**
 * Approval gate (audit D3): a pending teacher may only be approved when the
 * role-appropriate allocation is present and valid, so approval never makes an
 * incompletely configured teacher operational. Must run on the same
 * transaction client that locks the user row and clears the pending flag.
 *
 *  - class teacher (has a primary class): the class must exist in the
 *    teacher's school; no subject grants are required;
 *  - subject teacher (no primary class): at least one class, one subject and
 *    one valid class/subject grant, the same minimum POST and PUT enforce.
 */
export async function assertTeacherReadyForApproval(
  client: PoolClient,
  userId: string,
  schoolCode: string | null | undefined,
  assignedClass: string | null | undefined,
  assignedClassNames: string[] | null | undefined,
): Promise<void> {
  const { rows: requestedRows } = await client.query(
    `SELECT ta.role, ta.subject_id, c.name AS class_name
       FROM teacher_assignments ta
       JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
      WHERE ta.user_id=$1 AND ta.school_code=$2
        AND ta.origin='self_registration' AND ta.status='pending'`,
    [userId, schoolCode],
  );
  if (requestedRows.length) {
    const roles = [...new Set(requestedRows.map(row => row.role))];
    const classNames = [...new Set(requestedRows.map(row => String(row.class_name)))];
    if (roles.length !== 1 || !['class_teacher', 'subject_teacher'].includes(roles[0])) {
      throw new TeacherAssignmentValidationError('Teacher registration contains inconsistent teaching roles.');
    }
    const subjectIds = [...new Set(requestedRows
      .filter(row => row.role === 'subject_teacher' && row.subject_id != null)
      .map(row => Number(row.subject_id)))];
    if (roles[0] === 'subject_teacher' && !subjectIds.length) {
      throw new TeacherAssignmentValidationError('A subject teacher must have at least one assigned subject.');
    }
    const expectedGrantCount = roles[0] === 'class_teacher' ? classNames.length : classNames.length * subjectIds.length;
    if (requestedRows.length !== expectedGrantCount) {
      throw new TeacherAssignmentValidationError('The requested class/subject allocation is incomplete. Update the teacher allocation before approval.');
    }
    await validateTeacherAssignments(client, schoolCode, null, subjectIds);
    const { rows: validClasses } = await client.query(
      'SELECT name FROM classes WHERE school_code=$1 AND name=ANY($2::text[])',
      [schoolCode, classNames],
    );
    if (validClasses.length !== classNames.length) {
      throw new TeacherAssignmentValidationError("Every requested teaching class must belong to the teacher's school.");
    }
    return;
  }

  if (assignedClass?.trim()) {
    const { rows: subjectRows } = await client.query('SELECT 1 FROM teacher_subjects WHERE user_id=$1 LIMIT 1', [userId]);
    const { rows: pairRows } = await client.query('SELECT 1 FROM teacher_class_subjects WHERE user_id=$1 LIMIT 1', [userId]);
    if (subjectRows.length || pairRows.length) {
      throw new TeacherAssignmentValidationError('A teacher account must be either a class teacher or a subject teacher, never both.');
    }
    await validateTeacherAssignments(client, schoolCode, assignedClass, []);
    return;
  }

  const classNames = [...new Set((assignedClassNames ?? []).map((name) => name))];
  const { rows: subjectRows } = await client.query(
    'SELECT subject_id FROM teacher_subjects WHERE user_id=$1',
    [userId],
  );
  const subjectIds = subjectRows.map((row) => Number(row.subject_id));
  if (!classNames.length || !subjectIds.length) {
    throw new TeacherAssignmentValidationError(
      'A subject teacher must have at least one assigned class and one assigned subject before approval.',
    );
  }

  await validateTeacherAssignments(client, schoolCode, null, subjectIds);
  const { rows: classRows } = await client.query(
    'SELECT name FROM classes WHERE school_code=$1 AND name=ANY($2::text[])',
    [schoolCode, classNames],
  );
  if (classRows.length !== classNames.length) {
    throw new TeacherAssignmentValidationError('Every assigned class must belong to the teacher\'s school before approval.');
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
    throw new TeacherAssignmentValidationError(
      'A subject teacher must have at least one valid class/subject assignment before approval.',
    );
  }
}
