-- 0035: administrator-owned, date-specific attendance calendar.
-- Dates are explicit: the application never invents term dates or assumes weekdays are open.
CREATE TABLE IF NOT EXISTS public.attendance_calendar_days (
  id BIGSERIAL PRIMARY KEY,
  school_code TEXT NOT NULL REFERENCES public.schools(code) ON DELETE CASCADE,
  term_id INTEGER NOT NULL REFERENCES public.terms(id) ON DELETE CASCADE,
  calendar_date DATE NOT NULL,
  day_type TEXT NOT NULL CHECK (day_type IN ('open', 'holiday', 'closed')),
  note TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (term_id, calendar_date)
);
CREATE INDEX IF NOT EXISTS attendance_calendar_school_date_idx
  ON public.attendance_calendar_days(school_code, calendar_date);
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS last_attendance_date DATE;
