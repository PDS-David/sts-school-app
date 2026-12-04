-- 0031_teacher_report_submissions.sql
-- Teacher-created PDF report files are prepared on-device and uploaded when online.
-- Keep the original file and review history; returned reports are resubmitted as new rows.
CREATE TABLE IF NOT EXISTS public.teacher_report_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_code TEXT NOT NULL REFERENCES public.schools(code) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  class_name TEXT NOT NULL,
  term_id INTEGER NOT NULL REFERENCES public.terms(id) ON DELETE RESTRICT,
  academic_year TEXT NOT NULL,
  report_scope TEXT NOT NULL CHECK (report_scope IN ('class_teacher','subject_only')),
  roster_student_count INTEGER NOT NULL CHECK (roster_student_count BETWEEN 1 AND 1000),
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL CHECK (file_size BETWEEN 8 AND 12582912),
  file_sha256 CHAR(64) NOT NULL,
  report_pdf BYTEA NOT NULL,
  submission_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','accepted','returned')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  CONSTRAINT teacher_report_submission_pdf_signature CHECK (substring(report_pdf from 1 for 5) = decode('255044462d','hex'))
);
CREATE INDEX IF NOT EXISTS teacher_report_submissions_school_status_idx
  ON public.teacher_report_submissions(school_code, status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS teacher_report_submissions_teacher_idx
  ON public.teacher_report_submissions(teacher_id, submitted_at DESC);
