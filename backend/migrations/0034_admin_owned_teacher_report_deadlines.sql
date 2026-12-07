-- 0034_admin_owned_teacher_report_deadlines.sql
-- Reporting deadlines are managed by school administrators. The Principal is
-- not part of the teacher submission, review, or deadline-setting workflow.
CREATE TABLE IF NOT EXISTS public.teacher_report_deadlines (
  id BIGSERIAL PRIMARY KEY,
  school_code TEXT NOT NULL REFERENCES public.schools(code) ON DELETE CASCADE,
  term_id INTEGER NOT NULL REFERENCES public.terms(id) ON DELETE CASCADE,
  due_at TIMESTAMPTZ,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (school_code, term_id)
);
CREATE INDEX IF NOT EXISTS teacher_report_deadlines_term_idx
  ON public.teacher_report_deadlines(school_code, term_id);
