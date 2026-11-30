#!/usr/bin/env bash
# Probe the official NERDC LMIS portal for Primary 1-6 curriculum PDFs and fingerprint what is found.
# Read-only against the portal; writes only to the output directory. Never touches any database.
set -uo pipefail
OUT="${1:-docs/curriculum/primary1-6/discovery}"
WORK="$(mktemp -d)"
mkdir -p "$OUT/toc-text"
CSV="$OUT/NERDC_LMIS_PRIMARY_DISCOVERY.csv"
echo 'class,slot_number,source_url,http_status,bytes,sha256,pdf_pages,pdf_title_metadata,first_heading_lines,retrieved_utc' > "$CSV"
BASE="https://lmis.nerdcportals.com.ng"
esc() { printf '%s' "$1" | tr '\r\n"' '  ' | sed 's/  */ /g;s/^ //;s/ $//'; }
for n in 1 2 3 4 5 6; do
  for k in $(seq 1 30); do
    url="$BASE/pry_${n}/necurrdc/${k}.pdf"
    f="$WORK/p${n}_${k}.pdf"
    status="$(curl -L -sS --retry 2 --retry-delay 1 --connect-timeout 20 --max-time 120 -A 'Mozilla/5.0' -w '%{http_code}' -o "$f" "$url" 2>/dev/null || echo 000)"
    ts="$(date -u +%FT%TZ)"
    if [[ "$status" == "200" ]] && head -c 5 "$f" | grep -q '^%PDF-'; then
      bytes="$(stat -c %s "$f")"; sha="$(sha256sum "$f" | awk '{print $1}')"
      pages="$(pdfinfo "$f" 2>/dev/null | awk '/^Pages:/{print $2}')"
      title="$(pdfinfo "$f" 2>/dev/null | sed -n 's/^Title:[ ]*//p')"
      pdftotext -layout -l 12 "$f" "$OUT/toc-text/P${n}_${k}_first12pages.txt" 2>/dev/null
      heads="$(pdftotext -l 2 "$f" - 2>/dev/null | grep -v '^\s*$' | head -8 | tr '\n' '|')"
      echo "Primary $n,$k,$url,200,$bytes,$sha,$pages,\"$(esc "$title")\",\"$(esc "$heads")\",$ts" >> "$CSV"
      echo "FOUND P$n/$k $bytes $sha"
    else
      echo "Primary $n,$k,$url,$status,,,,,,$ts" >> "$CSV"
    fi
    rm -f "$f"
  done
done
echo "Done: $(grep -c ',200,' "$CSV") PDFs found"
