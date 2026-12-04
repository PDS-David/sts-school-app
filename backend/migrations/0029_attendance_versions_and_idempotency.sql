-- 0029: server-enforced attendance revisions and durable request replay.
-- Existing rows start at revision 1; a missing row is revision 0 from the client's point of view.
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='attendance_version_positive' AND conrelid='public.attendance'::regclass) THEN
    ALTER TABLE attendance ADD CONSTRAINT attendance_version_positive CHECK (version >= 1);
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS attendance_idempotency_keys (
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(actor_id,idempotency_key),
  CONSTRAINT attendance_idempotency_key_length CHECK (length(idempotency_key) BETWEEN 8 AND 200),
  CONSTRAINT attendance_idempotency_hash_shape CHECK (request_hash ~ '^[0-9a-f]{64}$')
);
CREATE INDEX IF NOT EXISTS attendance_idempotency_created_at_idx ON attendance_idempotency_keys(created_at);
