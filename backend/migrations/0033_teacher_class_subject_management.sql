-- Class-scoped subject management. Never delete a subject or its historical marks:
-- this table is an auditable active/inactive override over the staged curriculum.
CREATE TABLE IF NOT EXISTS teacher_class_subject_overrides (
  id SERIAL PRIMARY KEY,
  school_code TEXT NOT NULL REFERENCES schools(code) ON DELETE CASCADE,
  class_id INTEGER NOT NULL,
  subject_id INTEGER NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT teacher_class_subject_overrides_class_school_fk
    FOREIGN KEY (class_id, school_code) REFERENCES classes(id, school_code) ON DELETE CASCADE,
  CONSTRAINT teacher_class_subject_overrides_subject_school_fk
    FOREIGN KEY (subject_id, school_code) REFERENCES subjects(id, school_code) ON DELETE CASCADE,
  CONSTRAINT teacher_class_subject_overrides_class_subject_uq UNIQUE (class_id, subject_id)
);
CREATE INDEX IF NOT EXISTS teacher_class_subject_overrides_active_idx
  ON teacher_class_subject_overrides (school_code, class_id, is_active);

-- Add the two requested JSS subjects to the secondary catalogue and activate
-- them for each JSS class. This does not fabricate NERDC lesson content.
INSERT INTO subjects (school_code, name, code)
VALUES ('secondary', 'Business Studies', 'BUS'), ('secondary', 'History', 'HIS')
ON CONFLICT (school_code, name) DO NOTHING;

INSERT INTO teacher_class_subject_overrides
  (school_code, class_id, subject_id, is_active)
SELECT c.school_code, c.id, s.id, TRUE
FROM classes c
JOIN subjects s ON s.school_code = c.school_code
WHERE c.school_code = 'secondary'
  AND c.name IN ('JSS 1', 'JSS 2', 'JSS 3')
  AND s.name IN ('Business Studies', 'History')
ON CONFLICT (class_id, subject_id) DO UPDATE
  SET is_active = TRUE, updated_at = now();
