import { Router } from 'express';
import multer from 'multer';
import { createHash } from 'node:crypto';
import { query } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { audit } from '../utils/audit.js';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype !== 'application/pdf' && file.mimetype !== 'application/octet-stream') {
      return callback(new Error('Only PDF report files can be submitted.'));
    }
    callback(null, true);
  },
});
const parsePdfUpload = (req: any, res: any, next: any) => upload.single('report')(req, res, (error: any) => {
  if (!error) return next();
  return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
    error: error.code === 'LIMIT_FILE_SIZE' ? 'The report PDF must be 12 MB or smaller.' : error.message,
  });
});

function cleanFileName(value: unknown): string {
  const raw = typeof value === 'string' ? value : 'STS-class-report.pdf';
  const safe = raw.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
  return safe.toLowerCase().endsWith('.pdf') ? safe : (safe || 'STS-class-report') + '.pdf';
}

function adminSchool(req: any, selectedSchool?: unknown): string | null {
  if (req.user?.role !== 'admin') return null;
  const raw = typeof selectedSchool === 'string' ? selectedSchool : req.query.school_code;
  const requested = typeof raw === 'string' ? raw.trim() : '';
  if (req.user.school_code) return !requested || requested === req.user.school_code ? req.user.school_code : null;
  // An unbound admin is not automatically a global admin. Require the explicit
  // all-schools capability before accepting a client-selected tenant.
  if (req.user.can_manage_all_schools !== true) return null;
  return requested || null;
}

// Reporting deadlines live in teacher_report_deadlines (migration 0034). Submitting,
// reviewing and downloading reports never depend on that table, so an environment
// that has not applied 0034 yet must keep working with no deadline set instead of
// failing the schedule screens with a database error.
async function deadlinesTableAvailable(): Promise<boolean> {
  const { rows } = await query("SELECT to_regclass('public.teacher_report_deadlines') IS NOT NULL AS available");
  return rows[0]?.available === true;
}

// A teacher may submit only for a class/term covered by a currently approved
// assignment. The server derives the school and report scope; client metadata
// never grants a class or subject permission.

/**
 * Submission schedule is owned by the school administrator. Principals are
 * deliberately not an actor in this workflow: no principal approval or
 * acknowledgement is required for teachers to submit or administrators to
 * review reports.
 */
router.get('/mine/schedule', requireRole('teacher'), async (req, res) => {
  const className = typeof req.query.class_name === 'string' ? req.query.class_name.trim() : '';
  const termId = Number(req.query.term_id);
  if (!className || !Number.isSafeInteger(termId) || termId <= 0) {
    return res.status(400).json({ error: 'Choose an assigned class and term to view its submission deadline.' });
  }
  const hasDeadlines = await deadlinesTableAvailable();
  const { rows } = await query(
    `SELECT ${hasDeadlines ? 'd.due_at' : 'NULL::timestamptz AS due_at'}, t.name AS term_name, t.academic_year
       FROM teacher_assignments ta
       JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
       JOIN terms t ON t.id=$4 AND t.school_code=ta.school_code
       ${hasDeadlines ? 'LEFT JOIN teacher_report_deadlines d ON d.school_code=ta.school_code AND d.term_id=t.id' : ''}
      WHERE ta.user_id=$1 AND ta.school_code=$2 AND c.name=$3 AND ta.status='approved'
      LIMIT 1`,
    [req.user!.id, req.user!.school_code, className, termId],
  );
  if (!rows[0]) return res.status(403).json({ error: 'This class is not covered by your approved teacher assignment.' });
  return res.json({ schedule: rows[0] });
});

// Administrator schedule: every approved teacher/class allocation is listed,
// including teachers who have not submitted anything. This makes missing work
// visible instead of relying on a principal to remember or chase submissions.
router.get('/schedule', requireRole('admin'), async (req, res) => {
  const schoolCode = adminSchool(req);
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before viewing its reporting schedule.' });
  const termId = Number(req.query.term_id);
  if (!Number.isSafeInteger(termId) || termId <= 0) {
    return res.status(400).json({ error: 'Choose a term to view its reporting schedule.' });
  }
  const { rows: termRows } = await query(
    'SELECT id, name, academic_year FROM terms WHERE id=$1 AND school_code=$2',
    [termId, schoolCode],
  );
  if (!termRows[0]) return res.status(404).json({ error: 'The selected term was not found for this school.' });
  const hasDeadlines = await deadlinesTableAvailable();
  const { rows: scheduleRows } = await query(
    `WITH expected AS (
       SELECT DISTINCT ta.user_id, c.name AS class_name, ta.school_code
         FROM teacher_assignments ta
         JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
        WHERE ta.school_code=$1 AND ta.status='approved'
     )
     SELECT e.user_id AS teacher_id, u.full_name AS teacher_name, u.username AS teacher_username,
            e.class_name, ${hasDeadlines ? 'd.due_at' : 'NULL::timestamptz AS due_at'}, latest.id AS submission_id, latest.status AS submission_status,
            latest.submitted_at, latest.reviewed_at, latest.review_note
       FROM expected e
       JOIN users u ON u.id=e.user_id
       ${hasDeadlines ? 'LEFT JOIN teacher_report_deadlines d ON d.school_code=e.school_code AND d.term_id=$2' : ''}
       LEFT JOIN LATERAL (
         SELECT s.id, s.status, s.submitted_at, s.reviewed_at, s.review_note
           FROM teacher_report_submissions s
          WHERE s.school_code=e.school_code AND s.teacher_id=e.user_id
            AND s.class_name=e.class_name AND s.term_id=$2
            AND NOT EXISTS (SELECT 1 FROM teacher_report_submissions child WHERE child.supersedes_submission_id=s.id)
          ORDER BY s.submitted_at DESC LIMIT 1
       ) latest ON TRUE
      ORDER BY e.class_name, u.full_name, u.username`,
    [schoolCode, termId],
  );
  const { rows: deadlineRows } = hasDeadlines
    ? await query('SELECT due_at FROM teacher_report_deadlines WHERE school_code=$1 AND term_id=$2', [schoolCode, termId])
    : { rows: [] as any[] };
  const dueAt = deadlineRows[0]?.due_at ?? null;
  const completed = scheduleRows.filter((row: any) => row.submission_status === 'accepted').length;
  const submitted = scheduleRows.filter((row: any) => row.submission_status === 'submitted').length;
  const returned = scheduleRows.filter((row: any) => row.submission_status === 'returned').length;
  const outstanding = scheduleRows.filter((row: any) => !row.submission_status || row.submission_status === 'returned').length;
  return res.json({
    term: termRows[0], due_at: dueAt, deadlines_available: hasDeadlines,
    summary: { expected: scheduleRows.length, accepted: completed, awaiting_review: submitted, returned, outstanding },
    assignments: scheduleRows,
  });
});

router.put('/schedule', requireRole('admin'), async (req, res) => {
  const body = req.body ?? {};
  const schoolCode = req.user!.school_code ??
    (typeof body.school_code === 'string' ? body.school_code.trim() : '');
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before setting a reporting deadline.' });
  if (req.user!.school_code && req.user!.school_code !== schoolCode) {
    return res.status(403).json({ error: "You can't change another school's reporting schedule." });
  }
  const termId = Number(body.term_id);
  if (!Number.isSafeInteger(termId) || termId <= 0) {
    return res.status(400).json({ error: 'A valid term_id is required.' });
  }
  let dueAt: string | null = null;
  if (body.due_at !== null && body.due_at !== '') {
    if (typeof body.due_at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.due_at) ||
        !Number.isFinite(Date.parse(body.due_at + 'T23:59:59.000Z')) ||
        new Date(body.due_at + 'T23:59:59.000Z').toISOString().slice(0, 10) !== body.due_at) {
      return res.status(400).json({ error: 'Enter the deadline as a valid date in YYYY-MM-DD format.' });
    }
    dueAt = body.due_at + 'T23:59:59.000Z';
  }
  const { rows: terms } = await query(
    'SELECT id FROM terms WHERE id=$1 AND school_code=$2',
    [termId, schoolCode],
  );
  if (!terms[0]) return res.status(404).json({ error: 'The selected term was not found for this school.' });
  if (!(await deadlinesTableAvailable())) {
    return res.status(503).json({ error: 'Reporting deadlines are not available yet: the reporting-deadline database migration (0034) has not been applied. Report submission and review are not affected.' });
  }
  const { rows } = await query(
    `INSERT INTO teacher_report_deadlines (school_code, term_id, due_at, updated_by, updated_at)
     VALUES ($1,$2,$3,$4,clock_timestamp())
     ON CONFLICT (school_code, term_id) DO UPDATE
       SET due_at=EXCLUDED.due_at, updated_by=EXCLUDED.updated_by, updated_at=clock_timestamp()
     RETURNING school_code, term_id, due_at, updated_by, updated_at`,
    [schoolCode, termId, dueAt, req.user!.id],
  );
  await audit(req.user!, 'set_teacher_report_deadline', 'teacher_report_deadline', schoolCode + ':' + termId);
  return res.json({ schedule: rows[0] });
});

router.get('/mine', requireRole('teacher'), async (req, res) => {
  const { rows } = await query(
    `SELECT id, class_name, term_id, academic_year, report_scope, roster_student_count,
            file_name, file_size, file_sha256, status, submitted_at, reviewed_at, review_note,
            supersedes_submission_id,
            (SELECT child.id FROM teacher_report_submissions child WHERE child.supersedes_submission_id=teacher_report_submissions.id LIMIT 1) AS superseded_by_submission_id
       FROM teacher_report_submissions
      WHERE teacher_id=$1
      ORDER BY submitted_at DESC LIMIT 100`,
    [req.user!.id],
  );
  return res.json({ submissions: rows });
});

router.post('/', requireRole('teacher'), parsePdfUpload, async (req: any, res) => {
  const user = req.user!;
  const className = typeof req.body?.class_name === 'string' ? req.body.class_name.trim() : '';
  const termId = Number(req.body?.term_id);
  const academicYear = typeof req.body?.academic_year === 'string' ? req.body.academic_year.trim() : '';
  const reportScope = req.body?.report_scope;
  const rosterCount = Number(req.body?.roster_student_count);
  const submissionKey = typeof req.body?.submission_key === 'string' ? req.body.submission_key.trim() : '';
  const supersedesSubmissionId = typeof req.body?.supersedes_submission_id === 'string' ? req.body.supersedes_submission_id.trim() : '';
  const file = req.file;

  if (!user.school_code) return res.status(403).json({ error: 'Your teacher account is not assigned to a school.' });
  if (!className || className.length > 120 || !Number.isSafeInteger(termId) || termId <= 0 ||
      !academicYear || academicYear.length > 40 || !Number.isSafeInteger(rosterCount) || rosterCount < 1 || rosterCount > 1000 ||
      !submissionKey || submissionKey.length > 160 || (supersedesSubmissionId && !/^[0-9a-f-]{36}$/i.test(supersedesSubmissionId))) {
    return res.status(400).json({ error: 'Class, term, academic year, roster count and submission key are required.' });
  }
  if (!file?.buffer || file.buffer.length < 8 || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return res.status(400).json({ error: 'The uploaded file is not a valid PDF report.' });
  }

  const { rows: assignments } = await query(
    `SELECT DISTINCT ta.role
       FROM teacher_assignments ta
       JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
      WHERE ta.user_id=$1 AND ta.school_code=$2 AND c.name=$3 AND ta.status='approved'`,
    [user.id, user.school_code, className],
  );
  const roles = [...new Set(assignments.map((row: any) => row.role))];
  if (roles.length !== 1 || !['class_teacher', 'subject_teacher'].includes(roles[0])) {
    return res.status(403).json({ error: 'You do not have one valid approved teacher assignment for this class.' });
  }
  const expectedScope = roles[0] === 'class_teacher' ? 'class_teacher' : 'subject_only';
  if (reportScope !== expectedScope) {
    return res.status(403).json({ error: 'The report scope does not match your approved teacher role.' });
  }

  const { rows: terms } = await query(
    'SELECT id, academic_year FROM terms WHERE id=$1 AND school_code=$2',
    [termId, user.school_code],
  );
  if (!terms[0] || terms[0].academic_year !== academicYear) {
    return res.status(400).json({ error: 'The selected term does not belong to this school and academic year.' });
  }

  const { rows: rosterRows } = await query(
    `SELECT COUNT(*)::int AS roster_count
       FROM report_roster_memberships rrm
       JOIN students st ON st.id=rrm.student_id
      WHERE st.school_code=$1 AND rrm.class_name=$2 AND rrm.status='active' AND st.deleted_at IS NULL`,
    [user.school_code, className],
  );
  if (Number(rosterRows[0]?.roster_count ?? 0) !== rosterCount) {
    return res.status(409).json({ error: 'The submitted report roster count no longer matches the active class roster. Prepare the report again.' });
  }

  if (supersedesSubmissionId) {
    const { rows: priorRows } = await query(
      `SELECT id FROM teacher_report_submissions
        WHERE id=$1 AND teacher_id=$2 AND school_code=$3 AND class_name=$4
          AND term_id=$5 AND report_scope=$6 AND status='returned'
          AND NOT EXISTS (
            SELECT 1 FROM teacher_report_submissions child
             WHERE child.supersedes_submission_id=teacher_report_submissions.id
          )`,
      [supersedesSubmissionId, user.id, user.school_code, className, termId, reportScope],
    );
    if (!priorRows[0]) return res.status(409).json({ error: 'The report selected for correction is no longer a returned, current submission for this class and term.' });
  }

  const fileName = cleanFileName(file.originalname);
  const digest = createHash('sha256').update(file.buffer).digest('hex');
  let rows: any[];
  try {
    const inserted = await query(
      `INSERT INTO teacher_report_submissions
         (school_code, teacher_id, class_name, term_id, academic_year, report_scope,
          roster_student_count, file_name, file_size, file_sha256, report_pdf, submission_key, supersedes_submission_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (submission_key) DO NOTHING
       RETURNING id, class_name, term_id, academic_year, report_scope, roster_student_count,
                 file_name, file_size, file_sha256, status, submitted_at, supersedes_submission_id`,
      [user.school_code, user.id, className, termId, academicYear, reportScope,
       rosterCount, fileName, file.buffer.length, digest, file.buffer, submissionKey, supersedesSubmissionId || null],
    );
    rows = inserted.rows;
  } catch (error: any) {
    if (error?.code === '23505' && String(error?.constraint ?? '').includes('single_resubmission')) {
      return res.status(409).json({ error: 'A corrected report has already been submitted for that returned version. Refresh your submission history.' });
    }
    throw error;
  }
  if (!rows[0]) {
    const { rows: existing } = await query(
      'SELECT id, teacher_id, status, submitted_at FROM teacher_report_submissions WHERE submission_key=$1',
      [submissionKey],
    );
    if (!existing[0] || existing[0].teacher_id !== user.id) {
      return res.status(409).json({ error: 'This submission key has already been used.' });
    }
    return res.status(200).json({ submission: existing[0], duplicate: true });
  }

  await audit(user, 'submit_teacher_report', 'teacher_report_submission', String(rows[0].id));
  return res.status(201).json({ submission: rows[0] });
});

// Administrator inbox. A school-bound administrator cannot widen the tenant;
// a global administrator must explicitly select a school.
router.get('/', requireRole('admin'), async (req, res) => {
  const schoolCode = adminSchool(req);
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before viewing report submissions.' });
  const requestedStatus = typeof req.query.status === 'string' ? req.query.status : '';
  const status = requestedStatus || 'submitted';
  const allowedStatus = ['submitted', 'accepted', 'returned'];
  if (!allowedStatus.includes(status)) return res.status(400).json({ error: 'Invalid submission status filter.' });
  const { rows } = await query(
    `SELECT s.id, s.teacher_id, u.full_name AS teacher_name, u.username AS teacher_username,
            s.class_name, s.term_id, t.name AS term_name, s.academic_year, s.report_scope,
            s.roster_student_count, s.file_name, s.file_size, s.file_sha256, s.status,
            s.submitted_at, s.reviewed_at, s.review_note, s.supersedes_submission_id,
            (SELECT child.id FROM teacher_report_submissions child WHERE child.supersedes_submission_id=s.id LIMIT 1) AS superseded_by_submission_id
       FROM teacher_report_submissions s
       JOIN users u ON u.id=s.teacher_id
       JOIN terms t ON t.id=s.term_id AND t.school_code=s.school_code
      WHERE s.school_code=$1 AND s.status=$2
        AND ($2 <> 'submitted' OR NOT EXISTS (
          SELECT 1 FROM teacher_report_submissions child WHERE child.supersedes_submission_id=s.id
        ))
      ORDER BY s.submitted_at DESC LIMIT 250`,
    [schoolCode, status],
  );
  return res.json({ submissions: rows });
});

router.get('/:id/file', requireRole('admin'), async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).json({ error: 'Report submission not found.' });
  // Match inbox tenant selection for downloads too. A global administrator must
  // explicitly select the school; a school-bound administrator cannot widen scope.
  const schoolCode = adminSchool(req);
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before downloading report submissions.' });
  const { rows } = await query(
    'SELECT file_name, report_pdf FROM teacher_report_submissions WHERE id=$1 AND school_code=$2',
    [req.params.id, schoolCode],
  );
  const submission = rows[0];
  if (!submission) return res.status(404).json({ error: 'Report submission not found.' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${cleanFileName(submission.file_name)}"`);
  res.setHeader('Content-Length', String(submission.report_pdf.length));
  return res.send(submission.report_pdf);
});

router.patch('/:id/review', requireRole('admin'), async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).json({ error: 'Report submission not found.' });
  const schoolCode = adminSchool(req, req.body?.school_code);
  if (!schoolCode) return res.status(400).json({ error: 'Select a school before reviewing report submissions, and verify that your administrator account has access to that school.' });
  const status = req.body?.status;
  const note = typeof req.body?.review_note === 'string' ? req.body.review_note.trim() : '';
  if (!['accepted', 'returned'].includes(status)) return res.status(400).json({ error: 'Choose accepted or returned.' });
  if (status === 'returned' && !note) return res.status(400).json({ error: 'A reason is required when returning a report.' });
  if (note.length > 2000) return res.status(400).json({ error: 'The review note is too long.' });
  const { rows } = await query(
    `UPDATE teacher_report_submissions
        SET status=$3, reviewed_by=$4, reviewed_at=clock_timestamp(), review_note=$5
      WHERE id=$1 AND school_code=$2 AND status='submitted'
      RETURNING id, status, reviewed_at, review_note`,
    [req.params.id, schoolCode, status, req.user!.id, note || null],
  );
  if (!rows[0]) return res.status(409).json({ error: 'This submission has already been reviewed or is unavailable.' });
  await audit(req.user!, status === 'accepted' ? 'accept_teacher_report' : 'return_teacher_report',
    'teacher_report_submission', String(req.params.id));
  return res.json({ submission: rows[0] });
});

export default router;
