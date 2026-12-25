-- Document the separate, read-only student preview for staged NERDC topics.
-- STAGED remains non-active: it never enters normal subject/topic delivery,
-- lesson generation, assessments, sequencing, completion or learner progress.
COMMENT ON TABLE public.nerdc_curriculum_packages IS
  'Fingerprint-pinned NERDC curriculum packages. STAGED packages may be browsed only through the separate read-only student preview; only ACTIVE packages participate in the active curriculum.';
COMMENT ON TABLE public.nerdc_curriculum_topics IS
  'Per-topic NERDC source metadata and learning outcomes. STAGED rows are preview-only and do not create active topics, lessons, assessments or learner progress.';
COMMENT ON COLUMN public.nerdc_curriculum_topics.source_material IS
  'Verified source material retained for controlled curriculum delivery; the student preview endpoint does not expose this raw field.';
