#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL must be the Render PostgreSQL INTERNAL connection URL}"
: "${BACKUP_AGE_RECIPIENT:?BACKUP_AGE_RECIPIENT is required}"
: "${R2_ACCESS_KEY_ID:?R2_ACCESS_KEY_ID is required}"
: "${R2_SECRET_ACCESS_KEY:?R2_SECRET_ACCESS_KEY is required}"

case "$BACKUP_AGE_RECIPIENT" in
  age1*) ;;
  *) echo "ERROR: BACKUP_AGE_RECIPIENT must be an age public recipient." >&2; exit 1 ;;
esac

readonly R2_BUCKET="sts-school-postgres-backups"
readonly R2_ENDPOINT="https://82d65b797005eaecf399906613fa60d2.r2.cloudflarestorage.com"
readonly R2_REGION="auto"
WORK_DIR="$(mktemp -d)"
readonly WORK_DIR
readonly RESTORE_PORT="55432"

cleanup() {
  if pg_ctl -D "$WORK_DIR/pgdata" status >/dev/null 2>&1; then
    pg_ctl -D "$WORK_DIR/pgdata" -m fast -w stop >/dev/null 2>&1 || true
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

echo "Checking private PostgreSQL connection..."
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -A -t -c "SELECT 1" >/dev/null
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -A -t -c "SHOW server_version" > "$WORK_DIR/database-info.txt"

timestamp="$(date -u +'%Y%m%dT%H%M%SZ')"
encrypted_file="$WORK_DIR/sts-school-db-${timestamp}.dump.age"

echo "Creating PostgreSQL 18 custom-format dump..."
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --verbose --file="$WORK_DIR/database.dump"
test -s "$WORK_DIR/database.dump"

echo "Starting isolated PostgreSQL 18 restore-verification instance..."
initdb --pgdata="$WORK_DIR/pgdata" --encoding=UTF8 --no-locale --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$WORK_DIR/pgdata" -o "-h 127.0.0.1 -p $RESTORE_PORT" -w start >/dev/null
createdb --host=127.0.0.1 --port="$RESTORE_PORT" --username=postgres --template=template0 --encoding=UTF8 sts_backup_restore_check
pg_restore --list "$WORK_DIR/database.dump" > "$WORK_DIR/archive-list.txt"
test -s "$WORK_DIR/archive-list.txt"
pg_restore --verbose --exit-on-error --single-transaction --no-owner --no-privileges \
  --host=127.0.0.1 --port="$RESTORE_PORT" --username=postgres \
  --dbname=sts_backup_restore_check "$WORK_DIR/database.dump"

verification_sql="SELECT concat_ws(chr(124), current_database(), version(), (SELECT count(*)::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relkind IN (chr(114),chr(112))), (SELECT count(*)::text FROM schema_migrations), (SELECT count(*)::text FROM students), (SELECT count(*)::text FROM report_roster_memberships), (SELECT count(*)::text FROM audit_log))"
psql "postgresql://postgres@127.0.0.1:$RESTORE_PORT/sts_backup_restore_check?sslmode=disable" \
  -X -v ON_ERROR_STOP=1 -A -t -c "$verification_sql" > "$WORK_DIR/restore-verification.txt"

IFS='|' read -r restored_database restored_version restored_tables restored_migrations restored_students restored_memberships restored_audit < "$WORK_DIR/restore-verification.txt"
test "$restored_database" = "sts_backup_restore_check"
case "$restored_version" in *"PostgreSQL 18"*) ;; *) echo "ERROR: Restore verification did not use PostgreSQL 18." >&2; exit 1 ;; esac
test "$restored_tables" -ge 40
test "$restored_migrations" -ge 6
echo "Disposable PostgreSQL 18 restore passed: tables=$restored_tables migrations=$restored_migrations students=$restored_students roster_memberships=$restored_memberships audit_events=$restored_audit"

echo "Encrypting archive..."
age --recipient "$BACKUP_AGE_RECIPIENT" --output "$encrypted_file" "$WORK_DIR/database.dump"
rm -f "$WORK_DIR/database.dump"
test -s "$encrypted_file"
sha256sum "$encrypted_file" > "$encrypted_file.sha256"
archive_hash="$(cut -d' ' -f1 "$encrypted_file.sha256")"

{
  echo "created_at_utc=$timestamp"
  echo "database=sts_school_db_2"
  echo "postgres_client_image=postgres:18"
  cat "$WORK_DIR/database-info.txt"
  echo "encrypted_file=$(basename "$encrypted_file")"
  echo "disposable_restore=passed"
  cat "$WORK_DIR/restore-verification.txt"
  echo "sha256=$archive_hash"
} > "$WORK_DIR/manifest.txt"

echo "Uploading encrypted backup and verification metadata to Cloudflare R2..."
export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION="$R2_REGION"
object_prefix="sts-school-db/$(date -u +'%Y/%m/%d')/render-cron-$timestamp"

for file in "$encrypted_file" "$encrypted_file.sha256" "$WORK_DIR/manifest.txt" "$WORK_DIR/restore-verification.txt"; do
  aws s3 cp "$file" "s3://$R2_BUCKET/$object_prefix/$(basename "$file")" \
    --endpoint-url "$R2_ENDPOINT" --region "$R2_REGION" --only-show-errors
done

echo "Downloading encrypted archive from R2 and checking its SHA-256..."
aws s3 cp "s3://$R2_BUCKET/$object_prefix/$(basename "$encrypted_file")" "$WORK_DIR/r2-retrieved.dump.age" \
  --endpoint-url "$R2_ENDPOINT" --region "$R2_REGION" --only-show-errors
retrieved_hash="$(sha256sum "$WORK_DIR/r2-retrieved.dump.age" | cut -d' ' -f1)"
test "$archive_hash" = "$retrieved_hash" || { echo "ERROR: R2 retrieval checksum mismatch." >&2; exit 1; }

echo "SUCCESS: Private-network backup, PostgreSQL 18 restore verification, age encryption, R2 upload and retrieval checksum all passed."
echo "UTC timestamp: $timestamp"
echo "R2 object prefix: $object_prefix/"
echo "SHA-256: $archive_hash"
echo "Restore summary: $(cat "$WORK_DIR/restore-verification.txt")"
