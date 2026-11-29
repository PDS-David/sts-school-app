-- 0024: add the approved canonical secondary-school subject catalogue.
--
-- Scope: insert only the 24 canonical subject names for school_code='secondary'.
-- This does not import topics, assign subjects to teachers or students, alter
-- primary-school subjects, or modify any existing subject row.
--
-- Safe to re-run: the (school_code, name) unique constraint makes the insert
-- idempotent. Existing matching rows are left untouched.
--
-- Production execution requires the separate owner-approved migration workflow.
-- Do not run backend/src/db/seed.ts against production.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE code = 'secondary') THEN
    RAISE EXCEPTION 'Refusing secondary subject catalogue migration: schools.code=secondary does not exist';
  END IF;
END
$$;

INSERT INTO public.subjects (school_code, name)
VALUES
  ('secondary', 'Agricultural Science'),
  ('secondary', 'Biology'),
  ('secondary', 'Bookkeeping'),
  ('secondary', 'Catering Craft'),
  ('secondary', 'Chemistry'),
  ('secondary', 'Civic Education'),
  ('secondary', 'Commerce'),
  ('secondary', 'Computer Studies'),
  ('secondary', 'CRS/IRS'),
  ('secondary', 'Data Processing'),
  ('secondary', 'Economics'),
  ('secondary', 'English Language'),
  ('secondary', 'Financial Accounting'),
  ('secondary', 'Food and Nutrition'),
  ('secondary', 'French'),
  ('secondary', 'Further Mathematics'),
  ('secondary', 'Geography'),
  ('secondary', 'Government'),
  ('secondary', 'Literature-in-English'),
  ('secondary', 'Mathematics'),
  ('secondary', 'Physical & Health Education'),
  ('secondary', 'Physics'),
  ('secondary', 'Technical Drawing'),
  ('secondary', 'Yoruba')
ON CONFLICT (school_code, name) DO NOTHING;

DO $$
DECLARE
  canonical_count integer;
BEGIN
  SELECT count(*)
    INTO canonical_count
    FROM public.subjects
   WHERE school_code = 'secondary'
     AND name IN (
       'Agricultural Science',
       'Biology',
       'Bookkeeping',
       'Catering Craft',
       'Chemistry',
       'Civic Education',
       'Commerce',
       'Computer Studies',
       'CRS/IRS',
       'Data Processing',
       'Economics',
       'English Language',
       'Financial Accounting',
       'Food and Nutrition',
       'French',
       'Further Mathematics',
       'Geography',
       'Government',
       'Literature-in-English',
       'Mathematics',
       'Physical & Health Education',
       'Physics',
       'Technical Drawing',
       'Yoruba'
     );

  IF canonical_count <> 24 THEN
    RAISE EXCEPTION
      'Secondary subject catalogue verification failed: expected 24 canonical subjects, found %',
      canonical_count;
  END IF;
END
$$;
