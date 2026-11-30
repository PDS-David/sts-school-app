#!/usr/bin/env bash
# Read-only: find where Primary 3 and 6 revised-curriculum PDFs are published. Writes only under $1.
set -uo pipefail
OUT="${1:-docs/curriculum/primary1-6/discovery}"; mkdir -p "$OUT"
R="$OUT/NERDC_P3_P6_LINK_PROBE.csv"; echo 'probe,url,http_status,bytes,note' > "$R"
UA='Mozilla/5.0'
for page in https://nerdc.gov.ng/content_manager/new_curriculum_home.html https://nerdc.gov.ng/content_manager/pri1-3.html https://nerdc.gov.ng/content_manager/pri4-6.html https://lmis.nerdcportals.com.ng/ https://lmis.nerdcportals.com.ng/index.html; do
  f="$(mktemp)"; s="$(curl -L -sS --max-time 60 -A "$UA" -w '%{http_code}' -o "$f" "$page" 2>/dev/null || echo 000)"
  echo "landing,$page,$s,$(stat -c %s "$f" 2>/dev/null),html" >> "$R"
  grep -oiE 'href="[^"]+"' "$f" | sed 's/href="//;s/"$//' | grep -iE 'pry|primary|basic|pdf|curric|necurr' | sort -u | while read -r l; do echo "link_on_$(basename "$page"),\"$l\",,," >> "$R"; done
done
BASE=https://lmis.nerdcportals.com.ng
for n in 3 6; do
  for dir in "pry_$n/necurrdc" "pry_$n/necurrdc2" "pry_$n" "Pry_$n/necurrdc" "pry$n/necurrdc" "pry_${n}/curr" "primary_$n/necurrdc" "pry_${n}/necurr"; do
    for k in 1 2 12 14; do
      u="$BASE/$dir/$k.pdf"; s="$(curl -L -sS --max-time 30 -A "$UA" -w '%{http_code}' -o /dev/null "$u" 2>/dev/null || echo 000)"
      echo "variant,$u,$s,," >> "$R"
    done
  done
  s="$(curl -L -sS --max-time 30 -A "$UA" -w '%{http_code}' -o /dev/null "$BASE/pry_$n/necurrdc/" 2>/dev/null || echo 000)"; echo "dirlist,$BASE/pry_$n/necurrdc/,$s,," >> "$R"
done
