import type { PoolClient } from 'pg';
import { withTransaction } from '../db/pool.js';
import { auditInTransaction } from './audit.js';
import { usernameBaseFromName } from './password.js';
import { normalizeUsername } from './usernames.js';
import { isReservedUsername, reservedUsernamesFromClassNames } from './usernamePolicy.js';
import { isUsernameUniqueViolation } from './dbUniqueErrors.js';

type SelfClaimInput = {
  schoolCode: string;
  className: string;
  studentId: string;
  admissionNumber: string;
  accessCode: string;
  passwordHash: string;
  /**
   * Set when passwordHash is a peppered six-digit PIN the person chose
   * themselves (utils/pin.ts hashPin). The account is then a permanent PIN
   * holder (must_set_pin FALSE). Omitted: legacy behaviour, PIN still owed.
   */
  pinHashVersion?: number | null;
};

export type SelfClaimResult =
  | { kind: 'claimed'; username: string }
  | { kind: 'invalid_code' }
  | { kind: 'locked'; retryAfterMinutes: number }
  | { kind: 'student_not_found' };

type SelfRegistrationInput = {
  role: 'student' | 'parent' | 'teacher';
  fullName: string;
  phone: string;
  schoolCode: string;
  username: string;
  passwordHash: string;
  /** See SelfClaimInput.pinHashVersion. */
  pinHashVersion?: number | null;
  admissionNumber?: string;
  className?: string;
  wardAdmissionNumber?: string;
  teacherType?: 'class_teacher' | 'subject_teacher';
  teacherClassNames?: string[];
  teacherSubjectIds?: number[];
};

export type SelfRegistrationResult =
  | { kind: 'registered'; username: string }
  | { kind: 'username_taken' }
  | { kind: 'username_reserved' }
  | { kind: 'school_not_found' }
  | { kind: 'class_not_found' }
  | { kind: 'subject_not_found' }
  | { kind: 'student_not_found' }
  | { kind: 'parent_phone_exists' };

async function acquireKeyLock(client: PoolClient, key: string): Promise<void> {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [key]);
}

/**
 * One advisory-lock key per normalised username, shared by every path in this
 * module that creates a username (self-registration of every role, and the
 * student self-claim), so they serialise against each other.
 *
 * LIMIT: an advisory lock only protects code that takes it. Admin-created
 * users (routes/admin.ts) and parent auto-provisioning
 * (utils/parentProvisioning.ts) do NOT take it, and the database does not
 * enforce cross-role / cross-school username uniqueness. See
 * docs/auth/TEACHER_USERNAME_CONCURRENCY.md.
 */
async function acquireUsernameLock(client: PoolClient, username: string): Promise<void> {
  await acquireKeyLock(client, `username-create:${normalizeUsername(username)}`);
}

async function writeSecurityAudit(
  client: PoolClient,
  action: string,
  entity: string,
  entityId: string,
  schoolCode: string | null,
  detail: string,
): Promise<void> {
  await auditInTransaction(client, null, action, entity, entityId, detail, { schoolCode });
}

type ClassAccessCodeCheck =
  | { kind: 'valid' }
  | { kind: 'invalid_code' }
  | { kind: 'locked'; retryAfterMinutes: number };

/** Verify and serialize class-code attempts before any student names are read. */
async function verifyClassAccessCode(client: PoolClient, schoolCode: string, className: string, accessCode: string): Promise<ClassAccessCodeCheck> {
  const { rows } = await client.query(
    `SELECT id, code, fail_count, locked_until FROM class_access_codes WHERE school_code=$1 AND class_name=$2 FOR UPDATE`,
    [schoolCode, className],
  );
  const code = rows[0];
  if (!code) return { kind: 'invalid_code' };
  if (code.locked_until && new Date(code.locked_until).getTime() > Date.now()) {
    return { kind: 'locked', retryAfterMinutes: Math.ceil((new Date(code.locked_until).getTime() - Date.now()) / 60_000) };
  }
  if (code.code !== accessCode.trim()) {
    const failures = (code.fail_count ?? 0) + 1;
    if (failures >= 5) {
      await client.query(`UPDATE class_access_codes SET fail_count=0, locked_until=now() + interval '1 hour' WHERE id=$1`, [code.id]);
    } else {
      await client.query('UPDATE class_access_codes SET fail_count=$1 WHERE id=$2', [failures, code.id]);
    }
    await writeSecurityAudit(client, 'self_claim_failed', 'class_access_code', String(code.id), schoolCode, `attempt ${failures}`);
    return { kind: 'invalid_code' };
  }
  await client.query('UPDATE class_access_codes SET fail_count=0 WHERE id=$1', [code.id]);
  return { kind: 'valid' };
}

export type UnclaimedStudent = { id: string; full_name: string };
export type SelfClaimRosterResult = { kind: 'listed'; students: UnclaimedStudent[] } | Exclude<ClassAccessCodeCheck, { kind: 'valid' }>;

/** Return minimum roster fields only after the per-class access code passes. */
export async function listUnclaimedStudentRoster(input: { schoolCode: string; className: string; accessCode: string }): Promise<SelfClaimRosterResult> {
  return withTransaction(async (client) => {
    const check = await verifyClassAccessCode(client, input.schoolCode, input.className, input.accessCode);
    if (check.kind !== 'valid') return check;
    const { rows } = await client.query(
      `SELECT id, full_name FROM students WHERE school_code=$1 AND class_name=$2 AND user_id IS NULL AND deleted_at IS NULL ORDER BY full_name, id`,
      [input.schoolCode, input.className],
    );
    return { kind: 'listed', students: rows as UnclaimedStudent[] };
  });
}

/**
 * Claim an unlinked student account as one serializable unit of work.
 * The class-code row serializes failed-attempt counters; the student row
 * serializes competing claims; advisory locks serialize generated usernames.
 */
export async function claimStudentAccount(input: SelfClaimInput): Promise<SelfClaimResult> {
  return withTransaction(async (client) => {
    const codeCheck = await verifyClassAccessCode(client, input.schoolCode, input.className, input.accessCode);
    if (codeCheck.kind !== 'valid') return codeCheck;


    const studentWhere = `id=$1 AND school_code=$2 AND class_name=$3
         AND user_id IS NULL AND admission_number=$4 AND deleted_at IS NULL`;
    const studentParams = [input.studentId, input.schoolCode, input.className, input.admissionNumber.trim()];

    // Lock order is [class code row] -> [username locks] -> [student row], the
    // same username-before-student-row order registerSelfServiceAccount()
    // uses, so sharing the username lock key cannot create a deadlock cycle.
    // The student's name is read WITHOUT a row lock first only to derive the
    // username; it is re-checked once the row is locked.
    const { rows: preRows } = await client.query(`SELECT full_name FROM students WHERE ${studentWhere}`, studentParams);
    if (!preRows[0]) return { kind: 'student_not_found' };

    const baseUsername = usernameBaseFromName(preRows[0].full_name);
    let username = baseUsername;
    for (let suffix = 1; ; suffix++) {
      // Lock every candidate, not just the base: a teacher registering
      // 'john.doe1' must serialise against a claim that probes 'john.doe1'.
      await acquireUsernameLock(client, username);
      const { rows: taken } = await client.query('SELECT id FROM users WHERE lower(btrim(username))=$1', [username]);
      if (!taken.length) break;
      username = `${baseUsername}${suffix}`;
    }

    const { rows: studentRows } = await client.query(
      `SELECT id, full_name FROM students WHERE ${studentWhere} FOR UPDATE`,
      studentParams,
    );
    const student = studentRows[0];
    // Gone, claimed concurrently, or renamed between the read and the lock
    // (the username above was derived from the old name): safe to refuse; the
    // caller can simply retry.
    if (!student || usernameBaseFromName(student.full_name) !== baseUsername) return { kind: 'student_not_found' };

    const { rows: users } = await client.query(
      // pending_admin_review is TRUE (DEF-004b): a valid class code and admission number prove the
      // student is on the roster, but every public student registration still needs an
      // administrator's approval before any protected access is granted.
      `INSERT INTO users(username,password_hash,role,full_name,school_code,pending_admin_review,must_change_pw,must_set_pin,pin_hash_version,pin_set_at)
       VALUES($1,$2,'student',$3,$4,TRUE,FALSE,$5::int IS NULL,$5::int,CASE WHEN $5::int IS NULL THEN NULL ELSE clock_timestamp() END)
       RETURNING id,username`,
      [username, input.passwordHash, student.full_name, input.schoolCode, input.pinHashVersion ?? null],
    );
    const user = users[0];

    const { rows: linked } = await client.query(
      'UPDATE students SET user_id=$1 WHERE id=$2 AND user_id IS NULL RETURNING id',
      [user.id, student.id],
    );
    if (!linked[0]) throw new Error('Student was claimed concurrently; account creation rolled back.');

    await writeSecurityAudit(
      client,
      'self_claim_success',
      'user',
      String(user.id),
      input.schoolCode,
      `student ${student.id} in ${input.schoolCode}/${input.className}; pending administrator approval`,
    );

    return { kind: 'claimed', username: user.username };
  });
}

/**
 * Create a public self-registration and its enrollment/ward relationship
 * atomically. Advisory locks use the same normalized phone key as admin-side
 * parent provisioning, so both entry points serialize against each other.
 */
export async function registerSelfServiceAccount(
  input: SelfRegistrationInput,
): Promise<SelfRegistrationResult> {
  return withTransaction(async (client) => {
    // One normalisation everywhere: lower(btrim(username)), the same
    // expression the login lookup uses. The stored value is the normalised one.
    const username = normalizeUsername(input.username);
    await acquireUsernameLock(client, username);

    if (input.role === 'teacher') {
      // Reserved is decided before duplicate so a 'taken' answer never reveals
      // whether the admin console has already issued a class-teacher username.
      const { rows: classRows } = await client.query('SELECT name FROM classes');
      if (isReservedUsername(username, reservedUsernamesFromClassNames(classRows.map((r: { name: string }) => r.name)))) {
        return { kind: 'username_reserved' };
      }
    }

    const { rows: taken } = await client.query(
      'SELECT id FROM users WHERE lower(btrim(username))=$1',
      [username],
    );
    if (taken[0]) return { kind: 'username_taken' };

    const { rows: schools } = await client.query(
      'SELECT code FROM schools WHERE code=$1',
      [input.schoolCode],
    );
    if (!schools[0]) return { kind: 'school_not_found' };

    let studentId: string | null = null;
    let onlineClassName: string | null = null;
    if (input.role === 'teacher') {
      const classNames = [...new Set(input.teacherClassNames ?? [])];
      const requestedSubjectIds = input.teacherSubjectIds ?? [];
      const subjectIds = [...new Set(requestedSubjectIds)];
      if (requestedSubjectIds.length !== subjectIds.length) {
        throw new Error('Teaching subjects must be unique.');
      }
      if (!input.teacherType || !['class_teacher', 'subject_teacher'].includes(input.teacherType)) {
        throw new Error('Select whether you are registering as a class teacher or subject teacher.');
      }
      if (!classNames.length || classNames.some(name => typeof name !== 'string' || !name.trim())) {
        throw new Error('Select at least one teaching class.');
      }
      if (input.teacherClassNames?.length !== classNames.length) throw new Error('Teaching classes must be unique.');
      const { rows: classes } = await client.query(
        'SELECT name FROM classes WHERE school_code=$1 AND name=ANY($2::text[]) FOR SHARE',
        [input.schoolCode, classNames],
      );
      if (classes.length !== classNames.length) return { kind: 'class_not_found' };
      if (input.teacherType === 'subject_teacher') {
        if (!subjectIds.length || subjectIds.some(id => !Number.isSafeInteger(id) || id <= 0)) {
          throw new Error('Select at least one teaching subject.');
        }
        const { rows: subjects } = await client.query(
          'SELECT id FROM subjects WHERE school_code=$1 AND id=ANY($2::int[]) FOR SHARE',
          [input.schoolCode, subjectIds],
        );
        if (subjects.length !== subjectIds.length) return { kind: 'subject_not_found' };
      } else if (subjectIds.length) {
        throw new Error('Class teachers do not need to select individual subjects.');
      }
    }

    if (input.role === 'student') {
      if (input.className?.trim()) {
        const { rows: classes } = await client.query(
          'SELECT name FROM classes WHERE school_code=$1 AND name=$2 FOR SHARE',
          [input.schoolCode, input.className.trim()],
        );
        if (!classes[0]) return { kind: 'class_not_found' };
        onlineClassName = classes[0].name;
      } else if (input.admissionNumber?.trim()) {
        // Explicit admission-number linking remains available for an existing physical student.
        const { rows } = await client.query(
          `SELECT id FROM students
           WHERE school_code=$1 AND admission_number=$2
             AND user_id IS NULL AND deleted_at IS NULL
           FOR UPDATE`,
          [input.schoolCode, input.admissionNumber.trim()],
        );
        if (!rows[0]) return { kind: 'student_not_found' };
        studentId = String(rows[0].id);
      } else {
        return { kind: 'class_not_found' };
      }
    }

    if (input.role === 'parent') {
      const digits = input.phone.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        throw new Error('Parent phone must contain between 10 and 15 digits.');
      }
      const phoneSuffix = digits.slice(-10);

      // Match the exact lock key used by findOrCreateParent() so the public
      // registration flow cannot race admin-side parent auto-provisioning.
      await acquireKeyLock(client, phoneSuffix);
      const { rows: existingParent } = await client.query(
        `SELECT id FROM users
         WHERE role='parent'
           AND right(regexp_replace(phone,'\\D','','g'),10)=$1
         LIMIT 1
         FOR UPDATE`,
        [phoneSuffix],
      );
      if (existingParent[0]) return { kind: 'parent_phone_exists' };

      const { rows: wards } = await client.query(
        `SELECT id FROM students
         WHERE school_code=$1 AND admission_number=$2 AND deleted_at IS NULL
         FOR UPDATE`,
        [input.schoolCode, input.wardAdmissionNumber],
      );
      if (!wards[0]) return { kind: 'student_not_found' };
      studentId = String(wards[0].id);
    }

    // A path that does not take the username lock (admin-created users) can
    // still win the race; the partial unique indexes then reject this INSERT.
    // Report that as "taken", not as an unhandled database error. The
    // savepoint keeps the surrounding transaction usable.
    await client.query('SAVEPOINT username_insert');
    let users: Array<{ id: string; username: string }>;
    try {
      ({ rows: users } = await client.query(
        `INSERT INTO users(username,password_hash,role,full_name,phone,school_code,pending_admin_review,must_change_pw,must_set_pin,pin_hash_version,pin_set_at)
         VALUES($1,$2,$3,$4,$5,$6,TRUE,FALSE,$7::int IS NULL,$7::int,CASE WHEN $7::int IS NULL THEN NULL ELSE clock_timestamp() END)
         RETURNING id,username`,
        [username, input.passwordHash, input.role, input.fullName, input.phone, input.schoolCode, input.pinHashVersion ?? null],
      ));
    } catch (error) {
      if (isUsernameUniqueViolation(error)) {
        await client.query('ROLLBACK TO SAVEPOINT username_insert');
        return { kind: 'username_taken' };
      }
      throw error;
    }
    await client.query('RELEASE SAVEPOINT username_insert');
    const user = users[0];

    if (input.role === 'teacher') {
      const classNames = [...new Set(input.teacherClassNames ?? [])];
      if (input.teacherType === 'class_teacher') {
        await client.query(
          `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
           SELECT $1,$2,c.id,'class_teacher',NULL,'pending','self_registration'
             FROM classes c WHERE c.school_code=$2 AND c.name=ANY($3::text[])`,
          [user.id, input.schoolCode, classNames],
        );
      } else {
        await client.query(
          `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
           SELECT $1,$2,c.id,'subject_teacher',s.id,'pending','self_registration'
             FROM classes c CROSS JOIN subjects s
            WHERE c.school_code=$2 AND c.name=ANY($3::text[])
              AND s.school_code=$2 AND s.id=ANY($4::int[])`,
          [user.id, input.schoolCode, classNames, [...new Set(input.teacherSubjectIds ?? [])]],
        );
      }
    } else if (input.role === 'student' && onlineClassName) {
      // Independent online-learning profile: no admission number and no physical report-roster membership.
      await client.query(
        'INSERT INTO students(school_code,full_name,class_name,user_id) VALUES($1,$2,$3,$4)',
        [input.schoolCode, input.fullName, onlineClassName, user.id],
      );
    } else if (input.role === 'student') {
      const { rows: linked } = await client.query(
        'UPDATE students SET user_id=$1 WHERE id=$2 AND user_id IS NULL RETURNING id',
        [user.id, studentId],
      );
      if (!linked[0]) throw new Error('Student enrollment was claimed concurrently; registration rolled back.');
    } else if (input.role === 'parent') {
      await client.query(
        'INSERT INTO parent_wards(parent_id,student_id) VALUES($1,$2)',
        [user.id, studentId],
      );
    }

    await writeSecurityAudit(
      client,
      'self_register',
      'user',
      String(user.id),
      input.schoolCode,
      `role=${input.role} school=${input.schoolCode}`,
    );

    return { kind: 'registered', username: user.username };
  });
}
