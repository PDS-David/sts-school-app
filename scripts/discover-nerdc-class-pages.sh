#!/usr/bin/env bash
# Read-only: fetch the official class listing pages and record every link they publish.
set -uo pipefail
OUT="${1:-docs/curriculum/primary1-6/discovery}/class-pages"; mkdir -p "$OUT"
BASE=https://lmis.nerdcportals.com.ng
for n in 1 2 3 4 5 6; do
  for u in "$BASE/pry_$n" "$BASE/pry_$n/" "$BASE/pry_$n/necurrdc"; do
    f="$OUT/pry_${n}_$(echo "$u" | md5sum | cut -c1-6).html"
    code="$(curl -L -sS --max-time 60 -A 'Mozilla/5.0' -w '%{http_code}' -o "$f" "$u" 2>/dev/null || echo 000)"
    echo "$u $code $(stat -c %s "$f" 2>/dev/null)" >> "$OUT/_status.txt"
    grep -oiE "(href|src|data-[a-z]+)=[\"'][^\"']+[\"']" "$f" 2>/dev/null | grep -viE 'assets/(css|js|images|plugins)' | sort -u > "${f%.html}.links.txt"
  done
done
