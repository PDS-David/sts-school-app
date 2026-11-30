#!/usr/bin/env bash
# Read-only second probe: find where Primary 3 and Primary 6 revised-curriculum PDFs live. No DB access.
set -uo pipefail
OUT="${1:-docs/curriculum/primary1-6/discovery}"; mkdir -p "$OUT"
LOG="$OUT/PROBE2_P3_P6_RESULTS.txt"; : > "$LOG"
BASE="https://lmis.nerdcportals.com.ng"
get() { curl -L -sS --max-time 40 -A 'Mozilla/5.0' -w '\nHTTP:%{http_code}' "$1" 2>&1; }
echo "## Portal and landing pages (hrefs mentioning pdf/pry/primary/curr)" >> "$LOG"
for u in "$BASE/" "$BASE/index.html" "$BASE/index.php" "$BASE/necurrdc/" \
         "https://nerdc.gov.ng/content_manager/new_curriculum_home.html" \
         "https://nerdc.gov.ng/content_manager/pri1-3.html" "https://nerdc.gov.ng/content_manager/pri4-6.html"; do
  body="$(get "$u")"; code="${body##*HTTP:}"
  echo "-- $u -> $code, $(printf '%s' "$body" | wc -c) bytes" >> "$LOG"
  printf '%s' "$body" | grep -oiE "(href|src)=[\"'][^\"']+[\"']" | grep -iE 'pdf|pry|primary|basic|curr|necurr|lmis' | sort -u | head -150 >> "$LOG"
done
echo "## URL variants for Primary 3 and 6 (HTTP 200 + %PDF only)" >> "$LOG"
for n in 3 6; do
  for dir in "pry_$n" "pry$n" "pry_0$n" "primary_$n" "Pry_$n" "PRY_$n" "basic_$n" "pri_$n" "p$n" "primary$n"; do
    for sub in necurrdc necurdc curriculum; do
      for k in 1 2 3 12 14; do
        u="$BASE/$dir/$sub/$k.pdf"
        c="$(curl -L -s --max-time 20 -A 'Mozilla/5.0' -o /tmp/t.pdf -w '%{http_code}' "$u" 2>/dev/null || echo 000)"
        if [[ "$c" == "200" ]] && head -c5 /tmp/t.pdf | grep -q '^%PDF-'; then echo "FOUND $u" >> "$LOG"; fi
      done
    done
  done
done
echo "## Also: Primary 2 slot 13-16, Primary 5 slots 4,13,16-20, Primary 1 slots 14-20 re-check with alternate case" >> "$LOG"
echo done >> "$LOG"; cat "$LOG" | head -400
