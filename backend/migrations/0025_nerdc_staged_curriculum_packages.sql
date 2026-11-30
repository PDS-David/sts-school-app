-- Stage verified NERDC curriculum packages without overwriting legacy topic records.
-- Student visibility is controlled by package status; staged packages are never served.
CREATE TABLE IF NOT EXISTS nerdc_curriculum_packages (
  id SERIAL PRIMARY KEY,
  school_code TEXT NOT NULL REFERENCES schools(code) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_title TEXT NOT NULL,
  edition TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_sha256 CHAR(64) NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
  topic_count INTEGER NOT NULL CHECK (topic_count > 0),
  status TEXT NOT NULL DEFAULT 'STAGED'
    CHECK (status IN ('STAGED', 'ACTIVE', 'RETIRED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_id, source_sha256)
);

CREATE INDEX IF NOT EXISTS idx_nerdc_curriculum_packages_scope
  ON nerdc_curriculum_packages (school_code, class_name, subject_name, status);

-- One staged row per topic in a fingerprinted official PDF. topic_id remains
-- NULL until a package is explicitly activated into the student topics table.
CREATE TABLE IF NOT EXISTS nerdc_curriculum_topics (
  id SERIAL PRIMARY KEY,
  package_id INTEGER NOT NULL REFERENCES nerdc_curriculum_packages(id) ON DELETE CASCADE,
  topic_index INTEGER NOT NULL CHECK (topic_index > 0),
  title TEXT NOT NULL,
  theme TEXT,
  official_page TEXT NOT NULL,
  pdf_printed_page TEXT,
  pdf_page_index INTEGER,
  learning_outcome TEXT NOT NULL,
  registered_learning_outcome TEXT,
  source_material TEXT NOT NULL,
  topic_id INTEGER UNIQUE REFERENCES topics(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (package_id, topic_index)
);

CREATE INDEX IF NOT EXISTS idx_nerdc_curriculum_topics_package
  ON nerdc_curriculum_topics (package_id, topic_index);

-- Active NERDC topic rows replace legacy rows for the same class/subject in
-- the student topic list. Legacy rows remain stored and can be audited.
ALTER TABLE topics
  ADD COLUMN IF NOT EXISTS curriculum_source TEXT NOT NULL DEFAULT 'LEGACY'
  CHECK (curriculum_source IN ('LEGACY', 'NERDC'));
ALTER TABLE topics
  ADD COLUMN IF NOT EXISTS nerdc_package_id INTEGER
  REFERENCES nerdc_curriculum_packages(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_topics_nerdc_package
  ON topics (nerdc_package_id)
  WHERE nerdc_package_id IS NOT NULL;

COMMENT ON TABLE nerdc_curriculum_packages IS
  'Fingerprint-pinned NERDC curriculum packages. STAGED packages are not student-visible; ACTIVE packages replace legacy topics for their class/subject.';
COMMENT ON TABLE nerdc_curriculum_topics IS
  'Per-topic NERDC source material staged separately from legacy source_reference; topic_id is linked only during explicit package activation.';
COMMENT ON COLUMN topics.curriculum_source IS
  'LEGACY for existing/manual rows; NERDC for topics activated from a verified nerdc_curriculum_packages row.';
COMMENT ON COLUMN topics.nerdc_package_id IS
  'Links an activated NERDC topic to its fingerprint-pinned curriculum package.';
