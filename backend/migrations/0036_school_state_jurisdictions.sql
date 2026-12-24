-- 0036: persist each school's Nigerian state jurisdiction independently.
-- Existing schools remain unassigned until their registered state is verified;
-- no state is inferred from address, deployment location, or another school.
CREATE TABLE IF NOT EXISTS public.school_state_jurisdictions (
  school_code TEXT PRIMARY KEY REFERENCES public.schools(code) ON DELETE CASCADE,
  country_code CHAR(2) NOT NULL DEFAULT 'NG' CHECK (country_code = 'NG'),
  state_code TEXT NOT NULL CHECK (state_code = ANY (ARRAY['NG-AB', 'NG-AD', 'NG-AK', 'NG-AN', 'NG-BA', 'NG-BY', 'NG-BE', 'NG-BO', 'NG-CR', 'NG-DE', 'NG-EB', 'NG-ED', 'NG-EK', 'NG-EN', 'NG-FC', 'NG-GO', 'NG-IM', 'NG-JI', 'NG-KD', 'NG-KN', 'NG-KT', 'NG-KE', 'NG-KO', 'NG-KW', 'NG-LA', 'NG-NA', 'NG-NI', 'NG-OG', 'NG-ON', 'NG-OS', 'NG-OY', 'NG-PL', 'NG-RI', 'NG-SO', 'NG-TA', 'NG-YO', 'NG-ZA']::text[])),
  verification_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  source_reference TEXT,
  verified_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (verification_status = 'VERIFIED' AND verified_at IS NOT NULL)
    OR verification_status <> 'VERIFIED'
  )
);
CREATE INDEX IF NOT EXISTS school_state_jurisdictions_state_idx
  ON public.school_state_jurisdictions(state_code, verification_status);
