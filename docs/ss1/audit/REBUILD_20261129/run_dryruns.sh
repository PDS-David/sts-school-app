#!/usr/bin/env bash
# Read-only SS1 dry-runs. NEVER pass --yes. Runs with an empty environment so no DB credentials exist.
# Usage (repo root, deps installed): bash docs/ss1/audit/REBUILD_20261129/run_dryruns.sh
set -u
REPO="$(pwd)"; SRC=/tmp/ss1-src; PLANS=/tmp/ss1-plans; OUT="$REPO/docs/ss1/audit/REBUILD_20261129/dryrun"
rm -rf "$SRC" "$PLANS"; mkdir -p "$SRC" "$PLANS/subjects" "$OUT/subjects"
python3 -c "import zipfile;zipfile.ZipFile('docs/ss1/sources/SSS1-original.zip').extractall('$SRC')"
cd backend
env -i PATH="$PATH" HOME="$HOME" node --import tsx src/db/ingestTopics.ts --root "$SRC" --school-code secondary \
  --ss1-reviewed --ss1-plan "$PLANS/full_plan.json" > "$OUT/full_dryrun_stdout.txt" 2>&1; echo "full exit=$?"
for f in src/db/ss1/subjects/*.json; do s=$(basename "$f" .json)
  env -i PATH="$PATH" HOME="$HOME" node --import tsx src/db/ingestTopics.ts --root "$SRC" --school-code secondary \
    --ss1-reviewed --ss1-subject-slug "$s" --ss1-plan "$PLANS/subjects/$s.json" > "$OUT/subjects/$s.stdout.txt" 2>&1
  echo "$s exit=$?"
done
