-- 0037: Persist server-marked practice attempts for package-based SS1/SS2/SS3 lessons.
-- Reuses the existing student_curriculum_lesson_progress record; it does not
-- create a second assessment or scoring system. Completion remains distinct
-- from practice: an attempt-only row has completed_at NULL.

ALTER TABLE public.student_curriculum_lesson_progress
  ALTER COLUMN completed_at DROP NOT NULL,
  ALTER COLUMN completed_at DROP DEFAULT;

ALTER TABLE public.student_curriculum_lesson_progress
  ADD COLUMN IF NOT EXISTS practice_attempts JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS weak_areas JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.student_curriculum_lesson_progress
  ADD CONSTRAINT student_curriculum_practice_attempts_array
    CHECK (jsonb_typeof(practice_attempts) = 'array'),
  ADD CONSTRAINT student_curriculum_weak_areas_array
    CHECK (jsonb_typeof(weak_areas) = 'array');
