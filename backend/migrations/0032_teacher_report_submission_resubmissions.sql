-- 0032_teacher_report_submission_resubmissions.sql
-- Preserve each reviewed PDF and link a corrected upload to the returned version.
ALTER TABLE public.teacher_report_submissions
  ADD COLUMN IF NOT EXISTS supersedes_submission_id UUID
  REFERENCES public.teacher_report_submissions(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX IF NOT EXISTS teacher_report_submissions_single_resubmission_idx
  ON public.teacher_report_submissions(supersedes_submission_id)
  WHERE supersedes_submission_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS teacher_report_submissions_resubmission_idx
  ON public.teacher_report_submissions(supersedes_submission_id, submitted_at);
