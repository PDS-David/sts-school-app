-- 0026_teacher_assignments.sql
-- T-003A: per-class, per-role teacher assignments with an approval status, plus
-- the approved legacy backfill (docs/audits/T-003-teacher-role-permissions-audit.md,
-- sections 5, 6, 6.1 and 8).
--
-- Additive only: one new table, additive unique constraints on classes, subjects
-- and users, indexes, and INSERT-only backfill rows. This migration does not modify
-- or delete any existing row, and it does not touch users.assigned_class,
-- users.assigned_class_names, teacher_subjects or teacher_class_subjects.
-- It must not be run against production without separate owner approval.
--
-- Ship order (audit section 7): migration first, application code second. Until
-- the new code ships, the old code keeps using the legacy fields.
--
-- Rollback (schema only; legacy data is untouched so nothing else needs restoring):
--   DROP TABLE IF EXISTS teacher_assignments;
--   ALTER TABLE users    DROP CONSTRAINT IF EXISTS users_id_school_code_uq;
--   ALTER TABLE subjects DROP CONSTRAINT IF EXISTS subjects_id_school_code_uq;
--   ALTER TABLE classes  DROP CONSTRAINT IF EXISTS classes_id_school_code_uq;
--   DELETE FROM schema_migrations WHERE version = '0026';
-- (Do not drop the three constraints if T-002 has since started to reuse them.)
-- Assignments created through the new admin screens after release exist only in
-- teacher_assignments; if application code is rolled back they must be re-entered.
--
-- Accounts: only users with role = 'teacher' and a school_code are backfilled.
-- Account state follows middleware/auth.ts: is_active NOT TRUE (including NULL) is
-- treated as inactive, because requireAuth refuses such an account.

-- ── T-003A: per-class, per-role teacher assignments (migration 0026) ─────────
-- One row per class-teacher class, or per (class, subject) pair for a subject
-- teacher. Only status = 'approved' grants access. Legacy columns and tables
-- (users.assigned_class, users.assigned_class_names, teacher_subjects,
-- teacher_class_subjects) are retained and are never modified by this change.

-- Additive composite keys so that class, subject and user can be tied to the
-- same school at the database level. Names are reusable by T-002 (IF NOT EXISTS
-- semantics: do not create a second constraint with a different name).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'classes_id_school_code_uq' AND conrelid = 'public.classes'::regclass) THEN
    ALTER TABLE public.classes ADD CONSTRAINT classes_id_school_code_uq UNIQUE (id, school_code);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'subjects_id_school_code_uq' AND conrelid = 'public.subjects'::regclass) THEN
    ALTER TABLE public.subjects ADD CONSTRAINT subjects_id_school_code_uq UNIQUE (id, school_code);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'users_id_school_code_uq' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_id_school_code_uq UNIQUE (id, school_code);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS teacher_assignments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID    NOT NULL,
  school_code  TEXT    NOT NULL REFERENCES schools(code) ON DELETE CASCADE,
  class_id     INTEGER NOT NULL,
  role         TEXT    NOT NULL,
  subject_id   INTEGER,
  status       TEXT    NOT NULL,
  origin       TEXT    NOT NULL,
  decided_by   UUID REFERENCES users(id) ON DELETE SET NULL,
  decided_at   TIMESTAMPTZ,
  review_note  TEXT,
  legacy_ref   JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT teacher_assignments_user_school_fk
    FOREIGN KEY (user_id, school_code) REFERENCES users (id, school_code) ON DELETE CASCADE,
  CONSTRAINT teacher_assignments_class_school_fk
    FOREIGN KEY (class_id, school_code) REFERENCES classes (id, school_code) ON DELETE CASCADE,
  CONSTRAINT teacher_assignments_subject_school_fk
    FOREIGN KEY (subject_id, school_code) REFERENCES subjects (id, school_code) ON DELETE CASCADE,
  CONSTRAINT teacher_assignments_role_check
    CHECK (role IN ('class_teacher', 'subject_teacher')),
  CONSTRAINT teacher_assignments_subject_shape
    CHECK ((role = 'class_teacher' AND subject_id IS NULL) OR (role = 'subject_teacher' AND subject_id IS NOT NULL)),
  CONSTRAINT teacher_assignments_status_check
    CHECK (status IN ('pending', 'approved', 'review_required', 'rejected', 'inactive')),
  CONSTRAINT teacher_assignments_origin_check
    CHECK (origin IN ('admin', 'legacy_backfill')),
  CONSTRAINT teacher_assignments_review_note_required
    CHECK (status <> 'review_required' OR review_note IS NOT NULL)
);

-- Live rows are pending, approved or review_required. Rejected and inactive rows
-- are history and do not block a later re-assignment. There is deliberately NO
-- uniqueness on "one class teacher per class" (approved design decision 3).
CREATE UNIQUE INDEX IF NOT EXISTS teacher_assignments_live_class_teacher_uq
  ON teacher_assignments (user_id, class_id)
  WHERE role = 'class_teacher' AND status IN ('pending', 'approved', 'review_required');
CREATE UNIQUE INDEX IF NOT EXISTS teacher_assignments_live_subject_teacher_uq
  ON teacher_assignments (user_id, class_id, subject_id)
  WHERE role = 'subject_teacher' AND status IN ('pending', 'approved', 'review_required');
CREATE INDEX IF NOT EXISTS teacher_assignments_user_status_idx
  ON teacher_assignments (user_id, status);
CREATE INDEX IF NOT EXISTS teacher_assignments_class_role_status_idx
  ON teacher_assignments (class_id, role, status);
CREATE INDEX IF NOT EXISTS teacher_assignments_school_idx
  ON teacher_assignments (school_code);
CREATE INDEX IF NOT EXISTS teacher_assignments_approved_user_idx
  ON teacher_assignments (user_id) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS teacher_assignments_review_queue_idx
  ON teacher_assignments (school_code, user_id) WHERE status = 'review_required';

-- ── Backfill (migration only; deliberately not repeated in schema.sql) ───────
-- Rules: audit section 6. Precedence: a row that qualifies for review_required is
-- review_required whatever the account state; only rows that would otherwise be
-- approved take pending or inactive from the account state. decided_by and
-- decided_at stay NULL: no approval record is ever fabricated or backdated.
-- Re-running this statement inserts nothing (NOT EXISTS guards on legacy identity).
WITH teachers AS (
  SELECT u.id AS user_id,
         u.school_code,
         CASE WHEN NULLIF(btrim(u.assigned_class), '') IS NULL THEN NULL ELSE u.assigned_class END AS anchor_name,
         COALESCE(u.assigned_class_names, ARRAY[]::text[]) AS extra_names,
         CASE
           -- Owner decision (2026-12-02): an account that is BOTH inactive and still flagged
           -- pending (a rejected self-registration, see registrationDecisions.ts) is
           -- backfilled as 'pending', NOT 'inactive'. 'pending' rows grant nothing; the
           -- account stays inactive until an administrator explicitly approves it, and
           -- only then are its pending rows promoted to 'approved'.
           WHEN COALESCE(u.pending_admin_review, FALSE) AND u.is_active IS NOT TRUE THEN 'pending'
           WHEN u.is_active IS NOT TRUE THEN 'inactive'
           WHEN COALESCE(u.pending_admin_review, FALSE) THEN 'pending'
           ELSE 'approved'
         END AS base_status
    FROM users u
   WHERE u.role = 'teacher' AND u.school_code IS NOT NULL
),
anchor AS (
  -- The class-teacher row derived from assigned_class (the anchor class).
  SELECT t.user_id, t.school_code, t.base_status, c.id AS class_id, c.name AS class_name
    FROM teachers t
    JOIN classes c ON c.school_code = t.school_code AND c.name = t.anchor_name
   WHERE t.anchor_name IS NOT NULL
),
grants AS (
  -- Legacy grants whose teacher, class and subject all belong to one school.
  -- Anything else (cross-school or stale) creates no row and stays in the legacy table.
  SELECT g.user_id, g.class_id, g.subject_id, g.created_by, g.created_at,
         t.school_code, t.base_status,
         (g.created_by IS NULL) AS unverified
    FROM teacher_class_subjects g
    JOIN teachers t ON t.user_id = g.user_id
    JOIN classes  c ON c.id = g.class_id   AND c.school_code = t.school_code
    JOIN subjects s ON s.id = g.subject_id AND s.school_code = t.school_code
),
subsumed AS (
  -- Explicit grants in the anchor class: covered by the class-teacher role, no own row.
  SELECT a.user_id, a.class_id,
         jsonb_agg(jsonb_build_object(
           'table', 'teacher_class_subjects', 'user_id', g.user_id, 'class_id', g.class_id,
           'subject_id', g.subject_id, 'created_by', g.created_by, 'created_at', g.created_at
         ) ORDER BY g.subject_id) AS refs
    FROM anchor a
    JOIN grants g ON g.user_id = a.user_id AND g.class_id = a.class_id AND NOT g.unverified
   GROUP BY a.user_id, a.class_id
),
additional AS (
  -- Classes listed in assigned_class_names for a teacher who has an assigned_class.
  SELECT DISTINCT ON (t.user_id, c.id) t.user_id, t.school_code, c.id AS class_id, c.name AS class_name
    FROM teachers t
    CROSS JOIN LATERAL unnest(t.extra_names) AS n(class_name)
    JOIN classes c ON c.school_code = t.school_code AND c.name = n.class_name
   WHERE t.anchor_name IS NOT NULL AND c.name <> t.anchor_name
   ORDER BY t.user_id, c.id
),
class_rows AS (
  SELECT a.user_id, a.school_code, a.class_id, a.base_status AS status, NULL::text AS reason,
         jsonb_build_object(
           'source', 'users.assigned_class', 'user_id', a.user_id, 'class_name', a.class_name,
           'subsumed_grants', COALESCE(s.refs, '[]'::jsonb)
         ) AS legacy_ref
    FROM anchor a
    LEFT JOIN subsumed s ON s.user_id = a.user_id AND s.class_id = a.class_id
  UNION ALL
  SELECT d.user_id, d.school_code, d.class_id, 'review_required', 'LEGACY_ADDITIONAL_CLASS',
         jsonb_build_object('source', 'users.assigned_class_names', 'user_id', d.user_id, 'class_name', d.class_name)
    FROM additional d
),
class_flagged AS (
  SELECT r.*, count(*) OVER (PARTITION BY r.school_code, r.class_id) AS claims
    FROM class_rows r
),
subject_rows AS (
  SELECT g.user_id, g.school_code, g.class_id, g.subject_id,
         CASE WHEN g.unverified THEN 'review_required' ELSE g.base_status END AS status,
         CASE WHEN g.unverified THEN 'LEGACY_UNVERIFIED_GRANT' END AS review_note,
         jsonb_build_object(
           'source', 'teacher_class_subjects', 'user_id', g.user_id, 'class_id', g.class_id,
           'subject_id', g.subject_id, 'created_by', g.created_by, 'created_at', g.created_at
         ) AS legacy_ref
    FROM grants g
   WHERE g.unverified
      OR NOT EXISTS (SELECT 1 FROM anchor a WHERE a.user_id = g.user_id AND a.class_id = g.class_id)
)
INSERT INTO teacher_assignments
  (user_id, school_code, class_id, role, subject_id, status, origin, review_note, legacy_ref)
SELECT f.user_id, f.school_code, f.class_id, 'class_teacher', NULL::integer, f.status, 'legacy_backfill',
       CASE WHEN f.claims > 1 THEN concat_ws('; ', f.reason, 'DUPLICATE_CLASS_TEACHER_CLAIM') ELSE f.reason END,
       f.legacy_ref
  FROM class_flagged f
 WHERE NOT EXISTS (
         SELECT 1 FROM teacher_assignments x
          WHERE x.origin = 'legacy_backfill' AND x.role = 'class_teacher'
            AND x.user_id = f.user_id AND x.class_id = f.class_id)
UNION ALL
SELECT s.user_id, s.school_code, s.class_id, 'subject_teacher', s.subject_id, s.status, 'legacy_backfill',
       s.review_note, s.legacy_ref
  FROM subject_rows s
 WHERE NOT EXISTS (
         SELECT 1 FROM teacher_assignments x
          WHERE x.origin = 'legacy_backfill' AND x.role = 'subject_teacher'
            AND x.user_id = s.user_id AND x.class_id = s.class_id AND x.subject_id = s.subject_id);
