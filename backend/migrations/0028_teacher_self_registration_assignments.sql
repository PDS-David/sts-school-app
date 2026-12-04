-- 0028_teacher_self_registration_assignments.sql
-- Public teacher registration may submit requested allocations. They remain
-- pending and grant no access until an administrator approves the registration.
ALTER TABLE public.teacher_assignments
  DROP CONSTRAINT IF EXISTS teacher_assignments_origin_check;
ALTER TABLE public.teacher_assignments
  ADD CONSTRAINT teacher_assignments_origin_check
  CHECK (origin IN ('admin', 'legacy_backfill', 'self_registration'));
