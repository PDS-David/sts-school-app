// Teacher score and subject-remark writes are governed by approved assignment scope.
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import type { PoolClient } from 'pg';
import { requireAuth, requirePerm, requireRole } from '../middleware/auth.js';
import { getGrade } from '../utils/grades.js';
import { CLASS_PROGRESSION_REQUIRED_MESSAGE, hasSavedClassProgression } from '../utils/classProgressionGate.js';
import { firstComponentOverMax, normaliseComponent, scoreTotal } from '../utils/scoreComponents.js';
import { audit } from '../utils/audit.js';
import { termRank } from '../utils/terms.js';
import { checkTeacherStudentScope, checkTermSchoolScope } from '../utils/scope.js';
import type { AuthUser } from '../types/index.js';
import { sendPushToUser } from '../utils/push.js';
import {
  accessibleClasses, authorizeTeacherOperation, isClassTeacherFor, isMarkAuthorProtected, loadTeacherGrants,
  subjectScopeForClass,
  type AuthorizationDecision, type Queryable, type TeacherGrants,
} from '../utils/teacherAuthorization.js';
import { getExpectedCurriculumSubjects, getStudentTermCompleteness, summarizeCompleteness, summarizeSessionCompleteness } from '../services/reportCompleteness.js';

const router = Router();
// Teachers may enter and correct physical-class report scores. Every write
// is scoped by validateScoreWriteScope before it reaches the database.
// T-003A-02: teacher authority comes ONLY from approved teacher_assignments via the
// central service (utils/teacherAuthorization.ts). The legacy users.assigned_class /
// assigned_class_names / assigned_subject_ids fields and the teacher_subjects /
// teacher_class_subjects tables are never read for authorisation in this file.
router.use(requireAuth);

/** Pool-backed Queryable for reads that are not part of a transaction. */
const poolDb: Queryable = { query: (sql, params) => query(sql, params as unknown[] | undefined) };

/**
 * SQL predicate + params restricting score rows to a teacher's approved (class, subject) scope.
 * Class-teacher classes allow every subject; subject-teacher grants allow the exact pair only.
 * `classExpr` is the SQL expression for the row's class. Params are appended to `params`.
 */
function teacherScoreScopeSql(grants: TeacherGrants, classExpr: string, subjectExpr: string, params: unknown[]): string {
  const pairClasses: string[] = [];
  const pairSubjects: number[] = [];
  for (const [cn, ids] of Object.entries(grants.subjectGrants)) for (const id of ids) { pairClasses.push(cn); pairSubjects.push(id); }
  params.push(grants.classTeacherClasses); const ct = params.length;
  params.push(pairClasses); const pc = params.length;
  params.push(pairSubjects); const ps = params.length;
  return `(${classExpr} = ANY($${ct}::text[]) OR EXISTS (
            SELECT 1 FROM unnest($${pc}::text[], $${ps}::int[]) AS g(class_name, subject_id)
             WHERE g.class_name = ${classExpr} AND g.subject_id = ${subjectExpr}))`;
}

// Shared by POST /scores and POST /scores/bulk — see Pass 10 fix note below
// on why /bulk needs this too, not just type/shape validation.
const scoreEntrySchema = z.object({
  student_id:     z.string().uuid(),
  subject_id:     z.number().int().positive(),
  term_id:        z.number().int().positive(),
  // T-007: null (or omitted) = "not entered"; a number, including 0, = "entered". The API never
  // turns a blank into 0. Each row replaces the whole stored row, as before, so an omitted
  // component clears a previously entered one.
  ca1:            z.number().min(0).nullable().optional(),
  ca2:            z.number().min(0).nullable().optional(),
  exam:           z.number().min(0).nullable().optional(),
  teacher_remark: z.string().optional(),
});

/** Parsed entry with the three components normalised to number | null. */
function componentsOf(d: { ca1?: number | null; ca2?: number | null; exam?: number | null }) {
  return { ca1: normaliseComponent(d.ca1), ca2: normaliseComponent(d.ca2), exam: normaliseComponent(d.exam) };
}

/** Grade only a complete score; a blank or partly entered row has no grade yet. */
function gradeOf(c: ReturnType<typeof componentsOf>): string | null {
  const total = scoreTotal(c);
  return total === null ? null : getGrade(total);
}

/**
 * Validate and lock all three school-owned references for a score write.
 * Teachers are authorised through the central service (approved teacher_assignments) against the
 * student's active report-roster class, resolved inside the teacher's own school. All reads here use
 * the transaction client. `authCache` memoises the (class, subject) decision across a bulk batch;
 * the Option A overwrite check is never cached because it depends on each existing mark.
 */
async function validateScoreWriteScope(
  client: PoolClient,
  user: AuthUser,
  score: { student_id: string; subject_id: number; term_id: number },
  authCache?: Map<string, AuthorizationDecision>,
  options: { deferProgression?: boolean } = {},
): Promise<{ schoolCode: string } | { status: number; error: string }> {
  const { rows: studentRows } = await client.query(
    'SELECT school_code, class_name, deleted_at FROM students WHERE id=$1 FOR SHARE',
    [score.student_id],
  );
  const student = studentRows[0];
  if (!student || student.deleted_at) return { status: 404, error: 'Student not found' };
  const { rows: rosterRows } = await client.query(
    `SELECT class_name FROM report_roster_memberships
     WHERE student_id=$1 AND status='active'
     ORDER BY joined_at DESC LIMIT 1 FOR SHARE`,
    [score.student_id],
  );
  if (!rosterRows[0]) {
    return { status: 404, error: 'Student is not in an active physical report roster.' };
  }
  const physicalClassName = rosterRows[0].class_name;

  const { rows: subjectRows } = await client.query(
    'SELECT school_code FROM subjects WHERE id=$1 FOR SHARE',
    [score.subject_id],
  );
  const subject = subjectRows[0];
  if (!subject) return { status: 400, error: 'Subject not found' };

  const { rows: termRows } = await client.query(
    'SELECT school_code FROM terms WHERE id=$1 FOR SHARE',
    [score.term_id],
  );
  const term = termRows[0];
  if (!term) return { status: 404, error: 'Term not found' };

  if (!student.school_code || subject.school_code !== student.school_code || term.school_code !== student.school_code) {
    return { status: 400, error: 'Student, subject and term must all belong to the same school.' };
  }

  if (user.role !== 'admin') {
    if (user.role !== 'teacher') return { status: 403, error: 'Not authorized to write scores' };
    if (!user.school_code || user.school_code !== student.school_code) {
      return { status: 403, error: "You can't write scores outside your school" };
    }

    // The class is the student's active report-roster class, looked up by name inside the
    // teacher's school; the central service then re-verifies class, subject and the approved
    // assignment, so no client-supplied value is trusted.
    const { rows: classRows } = await client.query(
      'SELECT id FROM classes WHERE school_code=$1 AND name=$2 LIMIT 1 FOR SHARE',
      [student.school_code, physicalClassName],
    );
    const notAssigned = { status: 403, error: 'You can only write scores for your assigned classes and subjects.' };
    if (!classRows[0]) return notAssigned;
    const classId = Number(classRows[0].id);

    // An explicit class deactivation blocks future writes. Absence of an
    // override preserves the established score-write policy for legacy classes
    // whose curriculum packages have not been migrated yet.
    const { rows: subjectOverrideRows } = await client.query(
      `SELECT is_active
         FROM teacher_class_subject_overrides
        WHERE school_code=$1 AND class_id=$2 AND subject_id=$3
        FOR SHARE`,
      [student.school_code, classId, score.subject_id],
    );
    if (subjectOverrideRows[0]?.is_active === false) {
      return { status: 403, error: 'This subject has been removed from the student’s current class.' };
    }

    const cacheKey = `${classId}:${score.subject_id}`;
    let decision = authCache?.get(cacheKey);
    if (!decision) {
      decision = await authorizeTeacherOperation(
        client,
        { id: user.id, role: user.role, school_code: user.school_code },
        { operation: 'scores.write', classId, subjectId: score.subject_id },
      );
      authCache?.set(cacheKey, decision);
    }
    if (!decision.allowed) return notAssigned;

    // The current-year placement decision is required before any teacher may enter marks.
    // Bulk writes defer this until every row's authorization and score maxima are validated.
    if (!options.deferProgression && !(await hasSavedClassProgression(client, score.student_id, student.school_code))) {
      return { status: 409, error: CLASS_PROGRESSION_REQUIRED_MESSAGE };
    }


    // Option A overwrite policy. Class teachers of this exact class (and admins) may overwrite any
    // mark in scope. A subject-only teacher may correct another subject teacher's mark, but not an
    // administrator's, nor one authored by a user who CURRENTLY holds an approved class_teacher
    // assignment for this exact class. If that assignment is later revoked the mark becomes
    // overwritable (accepted Stage 1 limit; no author-role column).
    if (decision.via === 'subject_teacher') {
      const { rows: existingScores } = await client.query(
        `SELECT entered_by FROM scores
         WHERE student_id=$1 AND subject_id=$2 AND term_id=$3
         FOR UPDATE`,
        [score.student_id, score.subject_id, score.term_id],
      );
      const existing = existingScores[0];
      if (existing && existing.entered_by && existing.entered_by !== user.id &&
          await isMarkAuthorProtected(client, existing.entered_by, student.school_code, physicalClassName)) {
        return { status: 403, error: "A class teacher's or administrator's mark cannot be overwritten by a subject teacher." };
      }
    }

    const { rows: locks } = await client.query(
      'SELECT locked_at FROM class_locks WHERE school_code=$1 AND class_name=$2 AND term_id=$3 FOR SHARE',
      [student.school_code, physicalClassName, score.term_id],
    );
    if (locks[0]) {
      return { status: 403, error: 'This class is locked for the selected term. Ask an administrator to unlock it.' };
    }
  }

  return { schoolCode: student.school_code };
}

// ── GET /scores/teacher/overview — aggregate-only marking and class analytics ──
// A missing score row, or a row whose total is still NULL (a component not entered yet,
// T-007), represents an unentered subject/term mark and is counted as pending, never as a
// zero. This endpoint
// returns counts and aggregates only; it never returns student names, answer
// content, or AI essay marks. It follows the same class-vs-subject boundary as
// GET /scores and ScoreEntryScreen.
router.get('/teacher/overview', requirePerm('grades.read'), async (req, res) => {
  const user = req.user!;
  // requireAuth hydrates school_code from the admin's assigned school, or
  // from the school explicitly selected by a global administrator. Query
  // parameters may narrow that scope, but must never widen or replace it.
  const requestedSchoolCode = typeof req.query.school_code === 'string' ? req.query.school_code : null;
  const schoolCode = user.school_code;
  if ((user.role === 'admin' || user.role === 'teacher') &&
      requestedSchoolCode && requestedSchoolCode !== schoolCode) {
    return res.status(403).json({ error: "You can't view reporting data outside your selected school." });
  }
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before viewing reporting data.' });

  const requestedClassName = typeof req.query.class_name === 'string' ? req.query.class_name : null;
  let className: string | null = requestedClassName;
  let subjectIds: number[] | null = null;
  // Admins see class-level data; a teacher only for a class they are the approved class teacher of.
  let classLevelAllowed = user.role === 'admin';
  if (user.role === 'teacher') {
    const grants = await loadTeacherGrants(poolDb, user.id, schoolCode);
    const accessible = accessibleClasses(grants);
    const chooseMsg = 'Choose one of your assigned classes to view its marking overview.';
    if (requestedClassName) {
      className = accessible.includes(requestedClassName) ? requestedClassName : null;
    } else {
      const ownClass = [...grants.classTeacherClasses].sort()[0] ?? (accessible.length === 1 ? accessible[0] : null);
      className = ownClass ?? null;
    }
    if (!className) return res.status(403).json({ error: chooseMsg });
    subjectIds = subjectScopeForClass(grants, className);
    if (subjectIds !== null && !subjectIds.length) {
      return res.status(403).json({ error: 'No subject assignments are configured for this account.' });
    }
    classLevelAllowed = isClassTeacherFor(grants, className);
  }

  // Physical report-roster membership is the source of class size and student
  // retrieval. It must not depend on whether curriculum packages are configured.
  const rosterParams = [schoolCode, className];
  const { rows: rosterRows } = await query(
    `SELECT id, full_name, admission_number, class_name
       FROM (
         SELECT DISTINCT ON (st.id) st.id, st.full_name, st.admission_number, rrm.class_name
           FROM students st
           JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
          WHERE st.school_code=$1 AND st.deleted_at IS NULL
            AND ($2::text IS NULL OR rrm.class_name=$2)
          ORDER BY st.id, rrm.class_name
       ) roster
      ORDER BY full_name, id`,
    rosterParams,
  );

  // Availability is measured from the scoped active catalogue, not from
  // whether this class currently has roster members or score rows.
  const { rows: curriculumRows } = await query(
    `SELECT COUNT(DISTINCT active_subject.id)::int AS subject_count
       FROM (
         SELECT su.id
           FROM nerdc_curriculum_packages p
           JOIN subjects su ON su.school_code=p.school_code AND lower(su.name)=lower(p.subject_name)
          WHERE p.school_code=$1 AND p.status='ACTIVE'
            AND ($2::text IS NULL OR p.class_name=$2)
            AND NOT EXISTS (
              SELECT 1 FROM teacher_class_subject_overrides o
               JOIN classes c ON c.id=o.class_id
              WHERE o.school_code=p.school_code AND c.name=p.class_name
                AND o.subject_id=su.id AND o.is_active=FALSE
            )
         UNION
         SELECT su.id
           FROM teacher_class_subject_overrides o
           JOIN classes c ON c.id=o.class_id AND c.school_code=o.school_code
           JOIN subjects su ON su.id=o.subject_id AND su.school_code=o.school_code
          WHERE o.school_code=$1 AND o.is_active=TRUE
            AND ($2::text IS NULL OR c.name=$2)
       ) active_subject
      WHERE ($3::int[] IS NULL OR active_subject.id=ANY($3))`,
    [schoolCode, className, subjectIds],
  );

  const { rows: terms } = await query(
    'SELECT id, name, academic_year, days_opened FROM terms WHERE school_code=$1 AND is_current=TRUE LIMIT 1',
    [schoolCode],
  );
  const term = terms[0];
  if (!term) {
    return res.json({
      term: null,
      students: rosterRows,
      curriculum: {
        status: Number(curriculumRows[0]?.subject_count ?? 0) > 0 ? 'available' : 'curriculum_unavailable',
        subject_count: Number(curriculumRows[0]?.subject_count ?? 0),
        expected_score_entries: 0,
      },
      summary: {
        student_count: rosterRows.length,
        expected_score_entries: 0, marked_score_entries: 0, pending_score_entries: 0,
        average_score: null, pass_rate: null, attendance_rate: null,
        attendance_records: 0, pending_attendance_records: null, weekly_effort_entries: 0,
      },
      subjects: [],
      pending_students: [],
    });
  }

  const scopeParams = [schoolCode, className, subjectIds, term.id];
  const scopeWhere = `st.school_code=$1 AND su.school_code=$1 AND st.deleted_at IS NULL
    AND ($2::text IS NULL OR rrm.class_name=$2)
    AND ($3::int[] IS NULL OR su.id=ANY($3))`;
  // Curriculum determines expected assessment rows only. It never determines
  // whether an active physical-roster student exists or is returned.
  const expectedSubjectJoin = `JOIN LATERAL (
       SELECT DISTINCT active_subject.id
         FROM (
           SELECT s2.id
             FROM nerdc_curriculum_packages p
             JOIN subjects s2 ON s2.school_code=p.school_code AND lower(s2.name)=lower(p.subject_name)
            WHERE p.school_code=st.school_code AND p.class_name=rrm.class_name AND p.status='ACTIVE'
              AND NOT EXISTS (
                SELECT 1 FROM teacher_class_subject_overrides o
                 JOIN classes c ON c.id=o.class_id
                WHERE o.school_code=p.school_code AND c.name=p.class_name
                  AND o.subject_id=s2.id AND o.is_active=FALSE
              )
           UNION
           SELECT s2.id
             FROM teacher_class_subject_overrides o
             JOIN classes c ON c.id=o.class_id AND c.school_code=o.school_code
             JOIN subjects s2 ON s2.id=o.subject_id AND s2.school_code=o.school_code
            WHERE o.school_code=st.school_code AND c.name=rrm.class_name AND o.is_active=TRUE
         ) active_subject
     ) expected ON TRUE
     JOIN subjects su ON su.id=expected.id AND su.school_code=st.school_code`;

  const { rows: aggregateRows } = await query(
    `SELECT COUNT(*)::int AS expected_score_entries,
            COUNT(*) FILTER (WHERE sc.student_id IS NOT NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS started_score_entries,
            COUNT(*) FILTER (WHERE sc.total IS NOT NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS marked_score_entries,
            COUNT(*) FILTER (WHERE sc.student_id IS NOT NULL AND sc.total IS NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS pending_score_entries,
            ROUND(AVG(sc.total), 1) AS average_score,
            CASE WHEN COUNT(sc.total)=0 THEN NULL
              ELSE ROUND(COUNT(sc.total) FILTER (WHERE sc.total >= 40) * 100.0 / COUNT(sc.total), 1)
            END AS pass_rate
       FROM students st
       JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
       ${expectedSubjectJoin}
       LEFT JOIN scores sc ON sc.student_id=st.id AND sc.subject_id=su.id AND sc.term_id=$4
      WHERE ${scopeWhere}`,
    scopeParams,
  );

  const { rows: subjectRows } = await query(
    `SELECT su.id AS subject_id, su.name AS subject_name,
            COUNT(*)::int AS expected_score_entries,
            COUNT(*) FILTER (WHERE sc.student_id IS NOT NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS started_score_entries,
            COUNT(*) FILTER (WHERE sc.total IS NOT NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS marked_score_entries,
            COUNT(*) FILTER (WHERE sc.student_id IS NOT NULL AND sc.total IS NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS pending_score_entries,
            ROUND(AVG(sc.total), 1) AS average_score
       FROM students st
       JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
       ${expectedSubjectJoin}
       LEFT JOIN scores sc ON sc.student_id=st.id AND sc.subject_id=su.id AND sc.term_id=$4
      WHERE ${scopeWhere}
      GROUP BY su.id, su.name
      ORDER BY su.name`,
    scopeParams,
  );

  const { rows: pendingStudentRows } = await query(
    `SELECT st.id AS student_id, st.full_name, st.admission_number, rrm.class_name,
            COUNT(*) FILTER (WHERE sc.student_id IS NOT NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS expected_subject_count,
            COUNT(*) FILTER (WHERE sc.total IS NOT NULL
                         AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL))::int AS marked_subject_count,
            ARRAY_AGG(su.name ORDER BY su.name) FILTER (
              WHERE sc.student_id IS NOT NULL AND sc.total IS NULL
                AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL)
            ) AS pending_subjects
       FROM students st
       JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
       ${expectedSubjectJoin}
       LEFT JOIN scores sc ON sc.student_id=st.id AND sc.subject_id=su.id AND sc.term_id=$4
      WHERE ${scopeWhere}
      GROUP BY st.id, st.full_name, st.admission_number, rrm.class_name
     HAVING COUNT(*) FILTER (WHERE sc.student_id IS NOT NULL AND sc.total IS NULL
                AND (sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL)) > 0
      ORDER BY st.full_name, st.id`,
    scopeParams,
  );

  // Attendance aggregates use the active physical report roster. Weekly-effort
  // counts belong to online-learning activity and remain admin-only.
  let attendanceRate: number | null = null;
  let attendanceRecords = 0;
  let pendingAttendanceStudents: any[] = [];
  let weeklyEffortEntries = 0;
  if (classLevelAllowed) {
    const classParams = [schoolCode, className, term.id, term.days_opened];
    const { rows: attendanceRows } = await query(
      `SELECT COUNT(a.id)::int AS attendance_records,
              ROUND(AVG(100.0 * a.days_present / NULLIF($4::numeric, 0)), 1) AS attendance_rate
         FROM attendance a
         JOIN students st ON st.id=a.student_id
         JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
        WHERE st.school_code=$1 AND st.deleted_at IS NULL
          AND ($2::text IS NULL OR rrm.class_name=$2)
          AND a.term_id=$3`,
      classParams,
    );
    attendanceRate = attendanceRows[0]?.attendance_rate == null ? null : Number(attendanceRows[0].attendance_rate);
    attendanceRecords = attendanceRows[0]?.attendance_records ?? 0;
    if (Number(term.days_opened) > 0) {
      const { rows } = await query(
        `SELECT st.id AS student_id, st.full_name, st.admission_number, rrm.class_name
           FROM students st
           JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
           LEFT JOIN attendance a ON a.student_id=st.id AND a.term_id=$3
          WHERE st.school_code=$1 AND st.deleted_at IS NULL
            AND ($2::text IS NULL OR rrm.class_name=$2)
            AND a.id IS NULL
          ORDER BY st.full_name, st.id`,
        [schoolCode, className, term.id],
      );
      pendingAttendanceStudents = rows;
    }
    if (user.role === 'admin') {
      const { rows: effortRows } = await query(
        `SELECT COUNT(*)::int AS weekly_effort_entries
           FROM weekly_efforts we JOIN students st ON st.id=we.student_id
          WHERE st.school_code=$1 AND st.deleted_at IS NULL
            AND ($2::text IS NULL OR st.class_name=$2) AND we.term_id=$3`,
        classParams.slice(0, 3),
      );
      weeklyEffortEntries = effortRows[0]?.weekly_effort_entries ?? 0;
    }
  }

  const summary = aggregateRows[0] ?? {};
  const curriculumSubjectCount = Number(curriculumRows[0]?.subject_count ?? 0);
  const curriculumAvailable = curriculumSubjectCount > 0;
  return res.json({
    term,
    students: rosterRows,
    curriculum: {
      status: curriculumAvailable ? 'available' : 'curriculum_unavailable',
      subject_count: curriculumSubjectCount,
      // Backward-compatible API name used by the teacher marking overview.
      expected_score_entries: Number(summary.expected_score_entries ?? 0),
      started_score_entries: Number(summary.started_score_entries ?? 0),
    },
    summary: {
      ...summary,
      // Expected assessment rows are curriculum subjects × active physical-roster
      // students. The aggregate query's original count is the number already started.
      expected_score_entries: Number(summary.expected_score_entries ?? 0),
      started_score_entries: Number(summary.started_score_entries ?? 0),
      // The count is derived only from the exact same active-roster list returned above.
      student_count: classLevelAllowed ? rosterRows.length : null,
      average_score: summary.average_score == null ? null : Number(summary.average_score),
      pass_rate: summary.pass_rate == null ? null : Number(summary.pass_rate),
      attendance_rate: attendanceRate,
      attendance_records: attendanceRecords,
      pending_attendance_records: classLevelAllowed && Number(term.days_opened) > 0
        ? pendingAttendanceStudents.length : null,
      pending_attendance_students: classLevelAllowed ? pendingAttendanceStudents : [],
      weekly_effort_entries: weeklyEffortEntries,
    },
    subjects: subjectRows,
    pending_students: pendingStudentRows,
    // Flat alias retained for clients that consume attendance gaps independently of summary metrics.
    pending_attendance_students: pendingAttendanceStudents,
  });
});

// ── GET /scores?term_id=&class_name=&subject_id=&school_code= ─────────────────
router.get('/', requirePerm('grades.read'), async (req, res) => {
  const { term_id, class_name, subject_id, student_id, school_code, pdf_gate } = req.query as Record<string, string>;
  const user = req.user!;
  let teacherGrants: TeacherGrants | null = null;
  let sql = `SELECT sc.id, sc.ca1, sc.ca2, sc.exam, sc.total, sc.grade, sc.teacher_remark,
                    s.id AS student_id, s.full_name, COALESCE(rrm.class_name,s.class_name) AS class_name, s.admission_number,
                    sub.id AS subject_id, sub.name AS subject_name,
                    t.id AS term_id, t.name AS term_name
             FROM scores sc
             JOIN students s ON s.id=sc.student_id
             LEFT JOIN report_roster_memberships rrm ON rrm.student_id=s.id AND rrm.status='active'
             JOIN subjects sub ON sub.id=sc.subject_id AND sub.school_code=s.school_code
             JOIN terms t ON t.id=sc.term_id AND t.school_code=s.school_code
             WHERE 1=1`;
  const params: unknown[] = [];
  if (term_id) { params.push(term_id); sql += ` AND sc.term_id=$${params.length}`; }
  if (class_name) { params.push(class_name); sql += ` AND COALESCE(rrm.class_name,s.class_name)=$${params.length}`; }
  if (subject_id) { params.push(subject_id); sql += ` AND sc.subject_id=$${params.length}`; }
  if (student_id) { params.push(student_id); sql += ` AND sc.student_id=$${params.length}`; }
  if (user.role === 'teacher') {
    if (!user.school_code) return res.status(403).json({ error: 'Your teacher account is not assigned to a school.' });
    if (school_code && school_code !== user.school_code) {
      return res.status(403).json({ error: "You can't view scores outside your school." });
    }
    params.push(user.school_code); sql += ' AND s.school_code=$' + params.length;
    teacherGrants = await loadTeacherGrants(poolDb, user.id, user.school_code);
    if (!accessibleClasses(teacherGrants).length) {
      return res.json({ scores: [], completeness: [], completeness_summary: summarizeCompleteness([]), completeness_scope: term_id ? 'term' : 'term_required' });
    }
    sql += ` AND rrm.status='active' AND ${teacherScoreScopeSql(teacherGrants, 'rrm.class_name', 'sc.subject_id', params)}`;
  } else if (user.role === 'admin') {
    if (!user.school_code) return res.status(400).json({ error: 'Select a school before viewing scores.' });
    if (school_code && school_code !== user.school_code) return res.status(403).json({ error: "You can't view scores outside your selected school." });
    params.push(user.school_code); sql += ` AND s.school_code=$${params.length}`;
  }
  if (user.role !== 'admin') sql += ' AND s.deleted_at IS NULL';
  sql += ' ORDER BY COALESCE(rrm.class_name,s.class_name), s.full_name, sub.name';
  const { rows } = await query(sql, params);
  const completeness = term_id && user.school_code && (user.role === 'teacher' || user.role === 'admin')
    ? await getStudentTermCompleteness({
        schoolCode: user.school_code,
        termIds: [Number(term_id)],
        studentIds: student_id ? [student_id] : null,
        className: class_name || null,
        onlyEnteredAssessments: pdf_gate === 'true',
        access: { role: user.role, userId: user.id },
      })
    : [];
  return res.json({ scores: rows, completeness, completeness_summary: summarizeCompleteness(completeness), completeness_scope: term_id ? 'term' : 'term_required' });
});

// ── POST /scores  (upsert) ────────────────────────────────────────────────────
router.post('/', requireRole('admin', 'teacher'), async (req, res) => {
  const parsed = scoreEntrySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;

  const result = await withTransaction(async (client) => {
    const scope = await validateScoreWriteScope(client, req.user!, d);
    if ('error' in scope) return { ok: false as const, status: scope.status, error: scope.error };

    const { rows: schRows } = await client.query(
      'SELECT ca1_max, ca2_max, exam_max FROM schools WHERE code=$1 FOR SHARE',
      [scope.schoolCode],
    );
    const cfg = schRows[0] ?? { ca1_max: 20, ca2_max: 20, exam_max: 60 };
    const comps = componentsOf(d);
    if (firstComponentOverMax(comps, cfg)) {
      return {
        ok: false as const,
        status: 400,
        error: `Score exceeds maximum (CA1≤${cfg.ca1_max}, CA2≤${cfg.ca2_max}, Exam≤${cfg.exam_max})`,
      };
    }

    const grade = gradeOf(comps);
    const { rows } = await client.query(
      `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,teacher_remark,entered_by,updated_at,class_name)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now(),(SELECT COALESCE((SELECT class_name FROM report_roster_memberships WHERE student_id=$1 AND status='active' ORDER BY joined_at DESC LIMIT 1), class_name) FROM students WHERE id=$1))
       ON CONFLICT(student_id,subject_id,term_id)
       DO UPDATE SET ca1=$4,ca2=$5,exam=$6,grade=$7,teacher_remark=$8,entered_by=$9,updated_at=now(),
                     class_name=COALESCE(scores.class_name, EXCLUDED.class_name)
       RETURNING *`,
      [d.student_id, d.subject_id, d.term_id, comps.ca1, comps.ca2, comps.exam,
       grade, d.teacher_remark ?? null, req.user!.id],
    );
    return { ok: true as const, score: rows[0] };
  });

  if (!result.ok) return res.status(result.status).json({ error: result.error });
  await audit(req.user!, 'save_score', 'score', String(result.score.id));
  return res.json({ score: result.score });
});

// ── POST /scores/bulk  (batch entry for a whole class) ────────────────────────
router.post('/bulk', requireRole('admin', 'teacher'), async (req, res) => {
  const bodySchema = z.object({
    scores: z.array(scoreEntrySchema).min(1).max(500)
      .refine(items => new Set(items.map(s => `${s.student_id}:${s.subject_id}:${s.term_id}`)).size === items.length,
        'A student/subject/term score may appear only once per batch'),
  });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { scores } = parsed.data;

  // Validate and write the entire batch in one transaction. A failure on any
  // row (scope, school maxima, FK, numeric precision, or a database trigger)
  // rolls back every upsert rather than leaving a partially marked class.
  const result = await withTransaction(async (client) => {
    const authCache = new Map<string, AuthorizationDecision>();
    for (const score of scores) {
      const scope = await validateScoreWriteScope(client, req.user!, score, authCache, { deferProgression: true });
      if ('error' in scope) {
        return { ok: false as const, status: scope.status, error: scope.error };
      }

      const { rows: schRows } = await client.query(
        'SELECT ca1_max, ca2_max, exam_max FROM schools WHERE code=$1 FOR SHARE',
        [scope.schoolCode],
      );
      const cfg = schRows[0] ?? { ca1_max: 20, ca2_max: 20, exam_max: 60 };
      if (firstComponentOverMax(componentsOf(score), cfg)) {
        return {
          ok: false as const,
          status: 400,
          error: `Score exceeds maximum for one or more students (CA1≤${cfg.ca1_max}, CA2≤${cfg.ca2_max}, Exam≤${cfg.exam_max})`,
        };
      }
    }

    // As with bulk attendance, authorize the complete batch before returning a
    // progression conflict. This prevents an unconfirmed row from masking a
    // later out-of-scope row; no writes occur until all checks pass.
    if (req.user!.role === 'teacher') {
      const uniqueStudentIds = [...new Set(scores.map(score => score.student_id))].sort();
      for (const studentId of uniqueStudentIds) {
        const { rows: studentRows } = await client.query(
          'SELECT school_code FROM students WHERE id=$1 FOR SHARE', [studentId],
        );
        if (!(await hasSavedClassProgression(client, studentId, studentRows[0]?.school_code))) {
          return { ok: false as const, status: 409, error: CLASS_PROGRESSION_REQUIRED_MESSAGE };
        }
      }
    }

    const saved = [];
    for (const score of scores) {
      const comps = componentsOf(score);
      const grade = gradeOf(comps);
      const { rows } = await client.query(
        `INSERT INTO scores(student_id,subject_id,term_id,ca1,ca2,exam,grade,teacher_remark,entered_by,updated_at,class_name)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now(),(SELECT COALESCE((SELECT class_name FROM report_roster_memberships WHERE student_id=$1 AND status='active' ORDER BY joined_at DESC LIMIT 1), class_name) FROM students WHERE id=$1))
         ON CONFLICT(student_id,subject_id,term_id)
         DO UPDATE SET ca1=$4,ca2=$5,exam=$6,grade=$7,teacher_remark=$8,entered_by=$9,updated_at=now(),
                       class_name=COALESCE(scores.class_name, EXCLUDED.class_name)
         RETURNING *`,
        [score.student_id, score.subject_id, score.term_id, comps.ca1, comps.ca2, comps.exam,
         grade, score.teacher_remark ?? null, req.user!.id],
      );
      saved.push(rows[0]);
    }
    return { ok: true as const, saved };
  });

  if (!result.ok) return res.status(result.status).json({ error: result.error });
  const saved = result.saved;

  const subjectIds = [...new Set(scores.map(s => s.subject_id))];
  const termIds = [...new Set(scores.map(s => s.term_id))];
  await audit(
    req.user!, 'save_scores_bulk', 'score', undefined,
    `${saved.length} score(s) saved — subject(s) ${subjectIds.join(',')}, term(s) ${termIds.join(',')}`,
  );

  const studentIds = [...new Set(saved.map(s => s.student_id))];
  const { rows: studentUserRows } = await query(
    `SELECT user_id FROM students WHERE id = ANY($1) AND user_id IS NOT NULL`, [studentIds],
  );
  Promise.all(studentUserRows.map(r => sendPushToUser(r.user_id, {
    title: 'New score entered', body: 'A new score has been recorded for you.', data: { type: 'score' },
  }))).catch(err => console.error('Push send failed (scores bulk):', err));

  const completeness = req.user!.school_code
    ? await getStudentTermCompleteness({
        schoolCode: req.user!.school_code,
        termIds,
        studentIds,
        access: { role: req.user!.role as 'admin' | 'teacher', userId: req.user!.id },
      }) : [];
  return res.json({ saved: saved.length, completeness, completeness_summary: summarizeCompleteness(completeness) });
});

// ── PUT /scores/remarks  (subject remark only — never touches marks) ─────────
// A subject remark lives on the student's score row for (student, subject, term). This route edits
// that one column and nothing else, so a remark can be corrected without resubmitting marks and
// without the marks-entry overwrite policy. It never creates a score row (a remark cannot invent
// marks): if no mark has been recorded yet it answers 404. Authority is the central service's
// 'subject_remarks.write' operation against approved teacher_assignments, evaluated for the class
// the score row belongs to (its snapshot class, or the student's report class for older rows), so
// the subject teacher of that exact (class, subject) — or the class teacher of that class — can
// write it; every other teacher, pending/inactive assignments and the legacy fields cannot.
const subjectRemarkSchema = z.object({
  student_id:     z.string().uuid(),
  subject_id:     z.number().int().positive(),
  term_id:        z.number().int().positive(),
  teacher_remark: z.string().max(3000),
});

// ── GET /scores/remarks — read subject remarks using the same historical class scope as writes ──
router.get('/remarks', requirePerm('grades.read'), async (req, res) => {
  const { class_name, subject_id, term_id } = req.query as Record<string, string>;
  const subjectId = Number(subject_id);
  const termId = Number(term_id);
  const className = typeof class_name === 'string' ? class_name.trim() : '';
  if (!className || !Number.isSafeInteger(subjectId) || subjectId <= 0 || !Number.isSafeInteger(termId) || termId <= 0) {
    return res.status(400).json({ error: 'A valid class, subject and term are required.' });
  }

  const user = req.user!;
  const schoolCode = user.school_code;
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before viewing subject remarks.' });

  const { rows: classRows } = await query(
    'SELECT id FROM classes WHERE school_code=$1 AND name=$2 LIMIT 1',
    [schoolCode, className],
  );
  if (!classRows[0]) return res.status(404).json({ error: 'Class not found.' });
  const { rows: subjectRows } = await query(
    'SELECT id FROM subjects WHERE id=$1 AND school_code=$2',
    [subjectId, schoolCode],
  );
  if (!subjectRows[0]) return res.status(404).json({ error: 'Subject not found.' });
  const { rows: termRows } = await query(
    'SELECT id FROM terms WHERE id=$1 AND school_code=$2',
    [termId, schoolCode],
  );
  if (!termRows[0]) return res.status(404).json({ error: 'Term not found.' });

  if (user.role === 'teacher') {
    const grants = await loadTeacherGrants(poolDb, user.id, schoolCode);
    const subjectScope = subjectScopeForClass(grants, className);
    if (!accessibleClasses(grants).includes(className) || (subjectScope !== null && !subjectScope.includes(subjectId))) {
      return res.status(403).json({ error: 'You can only view remarks for your approved class and subject assignments.' });
    }
  } else if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to view subject remarks.' });
  }

  // A non-null scores.class_name is the immutable class snapshot stamped when the mark was
  // entered and must take precedence over the student's current roster class. The active roster
  // join is retained because the write route requires an active physical-report-roster member.
  // Legacy score rows with a null class snapshot necessarily fall back to the current roster.
  const { rows } = await query(
    `SELECT sc.id, sc.teacher_remark, s.id AS student_id, s.full_name
       FROM scores sc
       JOIN students s ON s.id=sc.student_id
       JOIN subjects su ON su.id=sc.subject_id AND su.school_code=s.school_code
       JOIN terms t ON t.id=sc.term_id AND t.school_code=s.school_code
       JOIN report_roster_memberships rrm ON rrm.student_id=s.id AND rrm.status='active'
      WHERE s.school_code=$1 AND s.deleted_at IS NULL
        AND sc.subject_id=$2 AND sc.term_id=$3
        AND COALESCE(sc.class_name, rrm.class_name, s.class_name)=$4
      ORDER BY s.full_name`,
    [schoolCode, subjectId, termId, className],
  );
  return res.json({ scores: rows });
});

router.put('/remarks', requireRole('admin', 'teacher'), async (req, res) => {
  const parsed = subjectRemarkSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const user = req.user!;
  const remark = d.teacher_remark.trim() === '' ? null : d.teacher_remark.trim();

  const result = await withTransaction(async (client) => {
    const { rows: studentRows } = await client.query(
      'SELECT school_code, deleted_at FROM students WHERE id=$1 FOR SHARE', [d.student_id],
    );
    const student = studentRows[0];
    if (!student || student.deleted_at) return { ok: false as const, status: 404, error: 'Student not found' };
    if (user.role === 'admin' && user.school_code && student.school_code !== user.school_code) {
      return { ok: false as const, status: 404, error: 'Student not found' };
    }
    const { rows: rosterRows } = await client.query(
      `SELECT class_name FROM report_roster_memberships
       WHERE student_id=$1 AND status='active' ORDER BY joined_at DESC LIMIT 1 FOR SHARE`,
      [d.student_id],
    );
    if (!rosterRows[0]) return { ok: false as const, status: 404, error: 'Student is not in an active physical report roster.' };

    const { rows: subjectRows } = await client.query('SELECT school_code FROM subjects WHERE id=$1', [d.subject_id]);
    const { rows: termRows } = await client.query('SELECT school_code FROM terms WHERE id=$1', [d.term_id]);
    if (!subjectRows[0]) return { ok: false as const, status: 400, error: 'Subject not found' };
    if (!termRows[0]) return { ok: false as const, status: 404, error: 'Term not found' };
    if (!student.school_code || subjectRows[0].school_code !== student.school_code || termRows[0].school_code !== student.school_code) {
      return { ok: false as const, status: 400, error: 'Student, subject and term must all belong to the same school.' };
    }

    const { rows: scoreRows } = await client.query(
      `SELECT id, class_name FROM scores WHERE student_id=$1 AND subject_id=$2 AND term_id=$3 FOR UPDATE`,
      [d.student_id, d.subject_id, d.term_id],
    );
    const classForRecord: string = scoreRows[0]?.class_name ?? rosterRows[0].class_name;

    if (user.role === 'teacher') {
      const notAssigned = { ok: false as const, status: 403, error: 'You can only write remarks for your assigned classes and subjects.' };
      if (!user.school_code || user.school_code !== student.school_code) return notAssigned;
      const { rows: classRows } = await client.query(
        'SELECT id FROM classes WHERE school_code=$1 AND name=$2 LIMIT 1', [student.school_code, classForRecord],
      );
      if (!classRows[0]) return notAssigned;
      const decision = await authorizeTeacherOperation(
        client,
        { id: user.id, role: user.role, school_code: user.school_code },
        { operation: 'subject_remarks.write', classId: Number(classRows[0].id), subjectId: d.subject_id },
      );
      if (!decision.allowed) return notAssigned;
      if (!(await hasSavedClassProgression(client, d.student_id, student.school_code))) {
        return { ok: false as const, status: 409, error: CLASS_PROGRESSION_REQUIRED_MESSAGE };
      }
      const { rows: locks } = await client.query(
        'SELECT 1 FROM class_locks WHERE school_code=$1 AND class_name=$2 AND term_id=$3 FOR SHARE',
        [student.school_code, classForRecord, d.term_id],
      );
      if (locks[0]) return { ok: false as const, status: 403, error: 'This class is locked for the selected term. Ask an administrator to unlock it.' };
    }

    if (!scoreRows[0]) {
      return { ok: false as const, status: 404, error: 'No mark has been recorded for this student, subject and term yet. Enter the mark first.' };
    }
    const { rows } = await client.query(
      `UPDATE scores SET teacher_remark=$1, updated_at=now() WHERE id=$2
       RETURNING id, student_id, subject_id, term_id, teacher_remark`,
      [remark, scoreRows[0].id],
    );
    return { ok: true as const, score: rows[0] };
  });

  if (!result.ok) return res.status(result.status).json({ error: result.error });
  await audit(user, 'save_subject_remark', 'score', String(result.score.id));
  return res.json({ score: result.score });
});

// ── Report read authorisation (shared by /report and /session-report) ────────
// Explicit allow-list: student (own record), parent (linked ward), teacher (own school and
// an approved teacher_assignments row covering the student's active report-roster class), admin
// (their school). Every other role, including finance_admin, is refused. Soft-deleted students are
// admin-only (see the end of this function).
// A teacher's access is the central service's view of approved assignments only. The result carries
// the per-class scope so callers return only permitted subjects and expose class-level data (overall
// position, class size, attendance, class record) solely to that class's approved class teacher.
// Reads here are not transactional, so they use the pool.
interface TeacherReportScope {
  grants: TeacherGrants;
  /** The student's active report-roster class, which the teacher has been shown to have access to. */
  className: string;
  classTeacher: boolean;
  /** null = every subject in the class (class teacher); otherwise the exact approved subject ids. */
  subjectIds: number[] | null;
}
type ReportAccess = { denied: { status: number; error: string } | null; teacher: TeacherReportScope | null };

async function authoriseReportAccess(
  user: AuthUser,
  student: { id: string; user_id: string | null; class_name: string; school_code: string; deleted_at?: string | Date | null },
): Promise<ReportAccess> {
  const { rows: reportMemberships } = await query(
    'SELECT class_name FROM report_roster_memberships WHERE student_id=$1 LIMIT 1',
    [student.id],
  );
  if (!reportMemberships[0]) return { denied: { status: 404, error: 'Student is not in the physical report roster.' }, teacher: null };
  // Use the report roster class, not the independently selected online-learning class.
  student.class_name = reportMemberships[0].class_name;

  let denied: { status: number; error: string } | null;
  let teacher: TeacherReportScope | null = null;
  switch (user.role) {
    case 'student':
      denied = student.user_id === user.id ? null : { status: 403, error: 'Access denied' };
      break;
    case 'parent': {
      const { rows: pw } = await query(
        'SELECT 1 FROM parent_wards WHERE parent_id=$1 AND student_id=$2', [user.id, student.id],
      );
      denied = pw.length ? null : { status: 403, error: 'Not your ward' };
      break;
    }
    case 'teacher': {
      const grants = user.school_code ? await loadTeacherGrants(poolDb, user.id, user.school_code) : null;
      const allowedClasses = grants ? accessibleClasses(grants) : [];
      if (!user.school_code || !grants || !allowedClasses.length) {
        denied = { status: 403, error: 'Report access requires assigned physical classes and subjects.' };
        break;
      }
      const { rows: memberships } = await query(
        `SELECT rrm.class_name FROM report_roster_memberships rrm
         JOIN students s ON s.id=rrm.student_id
         WHERE rrm.student_id=$1 AND rrm.status='active'
           AND rrm.class_name=ANY($2::text[]) AND s.school_code=$3 AND s.deleted_at IS NULL
         ORDER BY rrm.joined_at DESC LIMIT 1`,
        [student.id, allowedClasses, user.school_code],
      );
      if (!memberships[0]) {
        denied = { status: 404, error: 'Student is not in your active physical report roster.' };
      } else {
        student.class_name = memberships[0].class_name;
        teacher = {
          grants,
          className: student.class_name,
          classTeacher: isClassTeacherFor(grants, student.class_name),
          subjectIds: subjectScopeForClass(grants, student.class_name),
        };
        denied = null;
      }
      break;
    }
    case 'admin':
      // A school-bound administrator and a global administrator with a
      // selected school are both restricted to the hydrated school scope.
      denied = user.school_code && student.school_code !== user.school_code
        ? { status: 404, error: 'Student not found' }
        : null;
      break;
    default:
      denied = { status: 403, error: 'Access denied' };
  }
  if (denied) return { denied, teacher: null };
  // A soft-deleted student's report is visible to admin only (history is kept
  // for restore/records); every other role gets 404. Checked after the role
  // allow-list so unauthorised callers still see 403.
  if (student.deleted_at && user.role !== 'admin') return { denied: { status: 404, error: 'Student not found' }, teacher: null };
  return { denied: null, teacher };
}

// ── GET /scores/report/:student_id  (full term report) ───────────────────────
router.get('/report/:student_id', async (req, res) => {
  const { term_id, pdf_gate } = req.query as { term_id?: string; pdf_gate?: string };
  const pdfGate = pdf_gate === 'true';
  const user = req.user!;

  // Fetch student
  const { rows: stRows } = await query('SELECT * FROM students WHERE id=$1', [req.params.student_id]);
  const student = stRows[0];
  if (!student) return res.status(404).json({ error: 'Student not found' });

  // Authorisation: student sees own, parent sees ward, teacher sees own class, admin sees all
  const access = await authoriseReportAccess(user, student);
  if (access.denied) return res.status(access.denied.status).json({ error: access.denied.error });
  const teacherScope = access.teacher;

  // Resolve term
  let resolvedTermId = term_id;
  if (!resolvedTermId) {
    const { rows: tc } = await query(
      'SELECT id FROM terms WHERE school_code=$1 AND is_current=TRUE LIMIT 1', [student.school_code],
    );
    resolvedTermId = tc[0]?.id;
  }
  if (!resolvedTermId) return res.status(404).json({ error: 'No active term' });

  const parsedTermId = Number(resolvedTermId);
  const termScopeError = await checkTermSchoolScope(student.school_code, parsedTermId);
  if (termScopeError) return res.status(termScopeError.status).json({ error: termScopeError.error });

  const { rows: termRows } = await query(
    'SELECT * FROM terms WHERE id=$1 AND school_code=$2',
    [parsedTermId, student.school_code],
  );
  const term = termRows[0];

  // Teachers only receive score rows inside their approved (class, subject) scope. The class of a
  // row is its snapshot (scores.class_name) or, for pre-snapshot rows, the student's report class.
  const scoreParams: unknown[] = [student.class_name, student.id, resolvedTermId, student.school_code];
  const teacherScopeSql = teacherScope
    ? ` AND ${teacherScoreScopeSql(teacherScope.grants, 'COALESCE(sc.class_name, $1)', 'sc.subject_id', scoreParams)}`
    : '';

  // DATA-03: class comparison uses the class recorded on each score row
  // (scores.class_name, stamped when the score was written) so promoting a
  // student does not move a past term's average/highest/position. Where a row
  // has no snapshot (recorded before the column existed — not backfilled) it
  // falls back to the live students.class_name, i.e. exactly the old
  // behaviour; so historic reports stay approximate, not certified. For each
  // score row the target class is COALESCE(sc.class_name, $1) and a peer
  // counts when COALESCE(s2.class_name, rrm2.class_name, st2.class_name) equals it.
  const { rows: scoreRows } = await query(
    `SELECT sc.*, sub.name AS subject_name,
            (SELECT ROUND(AVG(s2.total),2) FROM scores s2 JOIN students st2 ON st2.id=s2.student_id
             LEFT JOIN report_roster_memberships rrm2 ON rrm2.student_id=st2.id AND rrm2.status='active'
             WHERE s2.subject_id=sc.subject_id AND s2.term_id=sc.term_id
               AND st2.school_code=$4 AND st2.deleted_at IS NULL
               AND COALESCE(s2.class_name, rrm2.class_name, st2.class_name)=COALESCE(sc.class_name, $1)) AS class_average,
            (SELECT MAX(s2.total) FROM scores s2 JOIN students st2 ON st2.id=s2.student_id
             LEFT JOIN report_roster_memberships rrm2 ON rrm2.student_id=st2.id AND rrm2.status='active'
             WHERE s2.subject_id=sc.subject_id AND s2.term_id=sc.term_id
               AND st2.school_code=$4 AND st2.deleted_at IS NULL
               AND COALESCE(s2.class_name, rrm2.class_name, st2.class_name)=COALESCE(sc.class_name, $1)) AS class_highest,
            -- Position within the class for THIS subject/term — standard
            -- competition ranking (ties share a position; the next distinct
            -- score skips ahead by the tie count, e.g. two students tied
            -- for 1st means the next student is 3rd, not 2nd). Matches the
            -- "Position" column in the report format the school actually
            -- uses (see reportPdf.ts) — added in the same pass that
            -- rebuilt the template to match it.
            -- T-007: a row whose total is still NULL (a component not entered) has no position;
            -- without this guard COUNT(*)+1 would hand it position 1.
            CASE WHEN sc.total IS NULL THEN NULL ELSE
            (SELECT COUNT(*)+1 FROM scores s2 JOIN students st2 ON st2.id=s2.student_id
             LEFT JOIN report_roster_memberships rrm2 ON rrm2.student_id=st2.id AND rrm2.status='active'
             WHERE s2.subject_id=sc.subject_id AND s2.term_id=sc.term_id
               AND st2.school_code=$4 AND st2.deleted_at IS NULL
               AND COALESCE(s2.class_name, rrm2.class_name, st2.class_name)=COALESCE(sc.class_name, $1)
               AND s2.total > sc.total) END AS subject_position
     FROM scores sc
     JOIN subjects sub ON sub.id=sc.subject_id AND sub.school_code=$4
     WHERE sc.student_id=$2 AND sc.term_id=$3${teacherScopeSql}
     ORDER BY sub.name`,
    scoreParams,
  );

  // Class-level data (attendance, class record, overall position, class size) belongs to the
  // approved class teacher of the class only; a subject-only teacher gets none of it.
  const isSubjectTeacher = !!teacherScope && !teacherScope.classTeacher;
  const { rows: attRows } = isSubjectTeacher ? { rows: [] as Array<{ days_present: number | null }> } : await query(
    'SELECT days_present FROM attendance WHERE student_id=$1 AND term_id=$2',
    [student.id, resolvedTermId],
  );
  const { rows: recRows } = isSubjectTeacher ? { rows: [] as Array<Record<string, unknown>> } : await query(
    'SELECT * FROM class_records WHERE student_id=$1 AND term_id=$2',
    [student.id, resolvedTermId],
  );

  // Determine the historical class first, then measure completeness against its ACTIVE curriculum.
  const snapshotCounts = new Map<string, number>();
  for (const r of scoreRows) if (r.class_name && [r.ca1, r.ca2, r.exam].some(value => value !== null && value !== undefined)) snapshotCounts.set(r.class_name, (snapshotCounts.get(r.class_name) ?? 0) + 1);
  let termClass: string = student.class_name;
  let bestCount = 0;
  for (const [cn, count] of snapshotCounts) if (count > bestCount) { termClass = cn; bestCount = count; }

  const expectedSubjects = await getExpectedCurriculumSubjects(
    student.school_code, termClass, teacherScope?.subjectIds ?? null,
  );
  const scoreBySubject = new Map<number, any>(scoreRows.map((row: any) => [Number(row.subject_id), row]));
  // The consolidated class PDF uses the teacher-entered assessment set. Other
  // term-report consumers retain the established full-curriculum completeness
  // view. Explicit zero is entered; an absent/all-NULL row is not a PDF item.
  const enteredScoreRows = scoreRows.filter((row: any) =>
    [row.ca1, row.ca2, row.exam].some(value => value !== null && value !== undefined),
  );
  const reportScores = (pdfGate
    ? enteredScoreRows
    : [
        ...scoreRows,
        ...expectedSubjects.filter(subject => !scoreBySubject.has(subject.id)).map(subject => ({
          id: null, student_id: student.id, subject_id: subject.id, subject_name: subject.name,
          ca1: null, ca2: null, exam: null, total: null, grade: null,
          teacher_remark: null, class_average: null, class_highest: null, subject_position: null,
          class_name: termClass,
        })),
      ]).sort((a: any, b: any) => String(a.subject_name).localeCompare(String(b.subject_name)));
  const completedExpectedRows = (pdfGate
    ? enteredScoreRows
    : expectedSubjects.map(subject => scoreBySubject.get(subject.id)).filter(Boolean))
    .filter((row: any) => row.ca1 != null && row.ca2 != null && row.exam != null && row.total != null);
  const expectedSubjectCount = pdfGate ? enteredScoreRows.length : expectedSubjects.length;
  const completedSubjectCount = completedExpectedRows.length;
  const incompleteSubjectCount = Math.max(0, expectedSubjectCount - completedSubjectCount);
  const assessmentStatus = expectedSubjectCount === 0
    ? (pdfGate ? 'complete' : 'curriculum_unavailable')
    : incompleteSubjectCount === 0 ? 'complete' : 'incomplete';
  const totalScore = completedExpectedRows.reduce((sum: number, row: any) => sum + Number(row.total), 0);
  const n = completedSubjectCount;

  // Class ranking uses each student's own teacher-entered assessments. Blank
  // curriculum subjects do not add zeroes or block an otherwise complete result.
  const noClassRank = isSubjectTeacher || (!!teacherScope && !teacherScope.grants.classTeacherClasses.includes(termClass));
  const { rows: classTotals } = noClassRank
    ? { rows: [] as Array<{ student_id: string; grand_total: number; grand_average: number; expected_subject_count: number; completed_subject_count: number }> }
    : await query(
      `WITH cohort AS (
         SELECT DISTINCT st3.id AS student_id
           FROM students st3
           LEFT JOIN report_roster_memberships rrm3
             ON rrm3.student_id=st3.id AND rrm3.status='active'
          WHERE st3.school_code=$3 AND st3.deleted_at IS NULL
            AND (
              rrm3.class_name=$1
              OR EXISTS (SELECT 1 FROM scores sx WHERE sx.student_id=st3.id AND sx.term_id=$2 AND sx.class_name=$1)
            )
       )
       SELECT c.student_id,
              COUNT(DISTINCT sc.subject_id) FILTER (
                WHERE sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL
              )::int AS expected_subject_count,
              COUNT(DISTINCT sc.subject_id) FILTER (WHERE sc.total IS NOT NULL)::int AS completed_subject_count,
              COALESCE(SUM(sc.total) FILTER (WHERE sc.total IS NOT NULL),0) AS grand_total,
              CASE WHEN COUNT(DISTINCT sc.subject_id) FILTER (WHERE sc.total IS NOT NULL)=0 THEN NULL
                   ELSE ROUND((SUM(sc.total) FILTER (WHERE sc.total IS NOT NULL) /
                     COUNT(DISTINCT sc.subject_id) FILTER (WHERE sc.total IS NOT NULL))::numeric,2)
              END AS grand_average
         FROM cohort c
         JOIN students st3 ON st3.id=c.student_id
         LEFT JOIN report_roster_memberships rrm3
           ON rrm3.student_id=st3.id AND rrm3.status='active'
         LEFT JOIN scores sc
           ON sc.student_id=c.student_id AND sc.term_id=$2
          AND COALESCE(sc.class_name,rrm3.class_name,st3.class_name)=$1
        GROUP BY c.student_id
       HAVING COUNT(DISTINCT sc.subject_id) FILTER (
                WHERE sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL
              )>0
          AND COUNT(DISTINCT sc.subject_id) FILTER (WHERE sc.total IS NOT NULL)=
              COUNT(DISTINCT sc.subject_id) FILTER (
                WHERE sc.ca1 IS NOT NULL OR sc.ca2 IS NOT NULL OR sc.exam IS NOT NULL
              )`,
      [termClass, resolvedTermId, student.school_code],
    );
  // Class size is the physical report roster plus students whose score
  // snapshots place them in this class for the requested historical term.
  // This includes roster members who have not yet received a score, excludes
  // unrostered online-only students, and keeps promoted students attached to
  // the class in which their historical scores were recorded.
  const { rows: classSizeRows } = noClassRank ? { rows: [] as Array<{ class_size: number }> } : await query(
    `SELECT COUNT(*)::int AS class_size
       FROM students st
      WHERE st.school_code=$2 AND st.deleted_at IS NULL
        AND (
          EXISTS (
            SELECT 1 FROM report_roster_memberships rrm
             WHERE rrm.student_id=st.id AND rrm.status='active' AND rrm.class_name=$1
          )
          OR EXISTS (
            SELECT 1 FROM scores sx
             WHERE sx.student_id=st.id AND sx.term_id=$3 AND sx.class_name=$1
          )
        )`,
    [termClass, student.school_code, resolvedTermId],
  );
  const classSize = noClassRank ? null : Number(classSizeRows[0]?.class_size ?? 0);
  const myRankRow = classTotals.find((r) => r.student_id === student.id);
  const overallPosition = assessmentStatus === 'complete' && myRankRow
    ? classTotals.filter((r) => Number(r.grand_average) > Number(myRankRow.grand_average)).length + 1
    : null;

  const reportStudent = user.role === 'teacher'
    ? { id: student.id, full_name: student.full_name, admission_number: student.admission_number, class_name: student.class_name }
    : student;

  return res.json({
    student: reportStudent,
    report_scope: teacherScope ? (teacherScope.classTeacher ? 'class_teacher' : 'subject_only') : null,
    term,
    scores: reportScores,
    attendance: { days_present: attRows[0]?.days_present ?? null, days_opened: term?.days_opened ?? 0 },
    class_record: recRows[0] ?? {},
    completeness: {
      expected_subject_count: expectedSubjectCount,
      completed_subject_count: completedSubjectCount,
      incomplete_subject_count: incompleteSubjectCount,
      status: assessmentStatus,
    },
    summary: {
      total_score: n ? totalScore : null,
      average: n ? +(totalScore / n).toFixed(2) : null,
      subject_count: n,
      expected_subject_count: expectedSubjectCount,
      completed_subject_count: completedSubjectCount,
      incomplete_subject_count: incompleteSubjectCount,
      assessment_status: assessmentStatus,
      overall_position: noClassRank ? null : overallPosition,
      class_size: classSize,
    },
  });
});

// ── GET /scores/session-report/:student_id?academic_year=  ────────────────────
// Collates whichever of the session's 3 terms (1st/2nd/3rd) have been entered
// so far into a running session total per subject, plus a grand total/average.
// Safe to call before the 3rd term exists yet — it reports on however many
// terms are present and flags `is_complete_session` once all 3 are in.
router.get('/session-report/:student_id', async (req, res) => {
  const { academic_year } = req.query as { academic_year?: string };
  const user = req.user!;

  const { rows: stRows } = await query('SELECT * FROM students WHERE id=$1', [req.params.student_id]);
  const student = stRows[0];
  if (!student) return res.status(404).json({ error: 'Student not found' });

  // Same authorisation as /scores/report/:student_id
  const access = await authoriseReportAccess(user, student);
  if (access.denied) return res.status(access.denied.status).json({ error: access.denied.error });
  const teacherScope = access.teacher;

  // Resolve the session (academic_year): default to the year of the school's current term
  let year = academic_year;
  if (!year) {
    const { rows: cur } = await query(
      'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE LIMIT 1',
      [student.school_code],
    );
    year = cur[0]?.academic_year;
  }
  if (!year) return res.status(404).json({ error: 'No academic year could be resolved for this session' });

  const { rows: termRows } = await query(
    'SELECT * FROM terms WHERE school_code=$1 AND academic_year=$2',
    [student.school_code, year],
  );
  if (!termRows.length) return res.status(404).json({ error: `No terms found for ${year}` });

  // A session is exactly 3 terms. POST/PUT /terms already enforce that cap at
  // write time — this is a defensive re-check, not the only guard.
  if (termRows.length > 3) {
    return res.status(500).json({
      error: `Data integrity issue: ${termRows.length} terms found for ${year} — a session must have exactly 3.`,
    });
  }
  const terms = [...termRows].sort((a, b) => termRank(a.name) - termRank(b.name));
  const termIds = terms.map(t => t.id);

  // A teacher only gets the subjects (and score rows recorded in the classes) of their approved scope.
  const assignedSubjectIds = teacherScope ? teacherScope.subjectIds : null;
  // $5 (the class used by the teacher scope predicate) is only bound for teachers: PostgreSQL
  // rejects a bind message that supplies more parameters than the statement references, which
  // made this report fail with a 500 for admin, student and parent viewers.
  const sessionParams: unknown[] = [student.id, termIds, student.school_code, assignedSubjectIds];
  if (teacherScope) sessionParams.push(student.class_name);
  const sessionScopeSql = teacherScope
    ? ` AND ${teacherScoreScopeSql(teacherScope.grants, 'COALESCE(sc.class_name, $5)', 'sc.subject_id', sessionParams)}`
    : '';
  const expectedSubjectRows = await getExpectedCurriculumSubjects(
    student.school_code, student.class_name, assignedSubjectIds,
  );
  const { rows: scoreRows } = await query(
    `SELECT sc.*, sub.name AS subject_name
     FROM scores sc JOIN subjects sub ON sub.id = sc.subject_id AND sub.school_code=$3
     WHERE sc.student_id=$1 AND sc.term_id = ANY($2::int[])
       AND ($4::int[] IS NULL OR sc.subject_id=ANY($4::int[]))${sessionScopeSql}
     ORDER BY sub.name`,
    sessionParams,
  );

  // Every subject is taken from the ACTIVE class curriculum, including subjects with no score row.
  const scoreBySubjectTerm = new Map<string, any>();
  for (const row of scoreRows) scoreBySubjectTerm.set(`${Number(row.subject_id)}:${Number(row.term_id)}`, row);
  const subjects = expectedSubjectRows.map(subject => {
    const term_scores = terms.map(term => {
      const row = scoreBySubjectTerm.get(`${Number(subject.id)}:${Number(term.id)}`);
      const missing_components = !row
        ? ['ca1', 'ca2', 'exam']
        : (['ca1', 'ca2', 'exam'] as const).filter(key => row[key] == null);
      const complete = !!row && missing_components.length === 0 && row.total != null;
      return {
        term_id: Number(term.id), term_name: term.name,
        total: complete ? Number(row.total) : null,
        status: complete ? 'complete' : row ? 'partial' : 'missing_assessment',
        missing_components,
      };
    });
    const recorded = term_scores.filter(item => item.status === 'complete').map(item => item.total as number);
    const session_total = recorded.length ? recorded.reduce((a,b) => a+b,0) : null;
    const session_average = recorded.length ? +(session_total! / recorded.length).toFixed(2) : null;
    return {
      subject_id: Number(subject.id), subject_name: subject.name,
      term_scores, terms_recorded: recorded.length, terms_expected: 3,
      incomplete_term_count: terms.length - recorded.length,
      session_total, session_average,
      session_grade: session_average === null ? null : getGrade(session_average),
      is_complete_session_subject: recorded.length === 3,
    };
  });
  const scoredSubjects = subjects.filter(subject => subject.terms_recorded > 0);
  const sessionCompleteness = summarizeSessionCompleteness({
    terms: terms.map(term => ({ id: Number(term.id), name: String(term.name) })),
    expectedSubjectCount: expectedSubjectRows.length,
    completedSubjectCounts: terms.map(term => subjects.filter(subject =>
      subject.term_scores.find(score => score.term_id === Number(term.id))?.status === 'complete').length),
    completeSessionSubjectCount: subjects.filter(subject => subject.is_complete_session_subject).length,
  });
  const {
    terms_present: termsPresent,
    missing_term_count: missingTermCount,
    expected_assessments: expectedAssessments,
    completed_assessments: completedAssessments,
    incomplete_assessments: incompleteAssessments,
    missing_term_assessments: missingTermAssessments,
    complete_subject_count: completeSubjectCount,
    incomplete_subject_count: incompleteSubjectCount,
    is_complete_session: sessionComplete,
    session_status: sessionStatus,
    term_completeness: termCompleteness,
  } = sessionCompleteness;

  const sessionSubjectOnly = !!teacherScope && !teacherScope.classTeacher;
  const { rows: attRows } = sessionSubjectOnly ? { rows: [] as Array<{ days_present: number | null }> } : await query(
    'SELECT days_present FROM attendance WHERE student_id=$1 AND term_id = ANY($2::int[])',
    [student.id, termIds],
  );
  const days_present = attRows.length
    ? attRows.reduce((sum, row) => sum + Number(row.days_present ?? 0), 0)
    : null;
  const days_opened = terms.reduce((sum, term) => sum + Number(term.days_opened ?? 0), 0);

  const grand_total = scoredSubjects.length
    ? scoredSubjects.reduce((sum, subject) => sum + Number(subject.session_total ?? 0), 0)
    : null;
  const grand_average = scoredSubjects.length
    ? +(scoredSubjects.reduce((sum, subject) => sum + Number(subject.session_average ?? 0), 0) / scoredSubjects.length).toFixed(2)
    : null;

  const reportStudent = user.role === 'teacher'
    ? { id: student.id, full_name: student.full_name, admission_number: student.admission_number, class_name: student.class_name, school_code: student.school_code }
    : student;
  return res.json({
    student: reportStudent,
    report_scope: teacherScope ? (teacherScope.classTeacher ? 'class_teacher' : 'subject_only') : null,
    academic_year: year,
    terms: terms.map(t => ({ id: t.id, name: t.name, is_current: t.is_current })),
    terms_present: termsPresent,
    is_complete_session: sessionComplete,
    session_status: sessionStatus,
    missing_term_count: missingTermCount,
    term_completeness: termCompleteness,
    assessment_completeness: {
      expected_assessments: expectedAssessments,
      completed_assessments: completedAssessments,
      incomplete_assessments: incompleteAssessments,
      missing_term_assessments: missingTermAssessments,
      expected_subject_count: expectedSubjectRows.length,
      complete_subject_count: completeSubjectCount,
      incomplete_subject_count: incompleteSubjectCount,
      status: sessionStatus,
    },
    subjects,
    attendance: sessionSubjectOnly
      ? { days_present: null, days_opened: null, terms_recorded: null, terms_expected: null }
      : { days_present, days_opened, terms_recorded: attRows.length, terms_expected: terms.length },
    summary: {
      grand_total,
      grand_average,
      subject_count: scoredSubjects.length,
      expected_subject_count: expectedSubjectRows.length,
      complete_subject_count: completeSubjectCount,
      incomplete_subject_count: incompleteSubjectCount,
    },
  });
});

export default router;
