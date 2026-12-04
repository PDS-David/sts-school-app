-- 0030_class_term_report_generation.sql
-- Administrator-controlled, idempotent consolidated class-term report snapshots.
CREATE TABLE IF NOT EXISTS public.class_term_report_settings (
  school_code TEXT PRIMARY KEY REFERENCES public.schools(code) ON DELETE CASCADE,
  auto_generate BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.class_term_report_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_code TEXT NOT NULL REFERENCES public.schools(code) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  term_id INTEGER NOT NULL REFERENCES public.terms(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL,
  roster_student_count INTEGER NOT NULL CHECK (roster_student_count > 0),
  report_html TEXT NOT NULL,
  generated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT class_term_report_documents_school_class_term_uq
    UNIQUE (school_code, class_name, term_id)
);

CREATE INDEX IF NOT EXISTS class_term_report_documents_school_term_idx
  ON public.class_term_report_documents(school_code, term_id, class_name);
