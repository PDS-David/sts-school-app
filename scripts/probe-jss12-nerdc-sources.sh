#!/usr/bin/env bash
# Probe candidate official NERDC LMIS PDFs for JSS1/JSS2. Output is DISCOVERY ONLY:
# a successful download never marks a source verified. Verification needs a human-reviewed
# cover title/class/edition check and an entry in NERDC_OFFICIAL_PDF_FINGERPRINTS.csv.
set -uo pipefail
out_dir="${1:?output dir}"; work="${2:?work dir}"
mkdir -p "$out_dir" "$work"
csv="$out_dir/JSS1_JSS2_PDF_PROBE.csv"
echo 'class,n,url,http_status,bytes,is_pdf,sha256,pdf_pages,pdf_title,cover_text_first_lines,edition_hint' > "$csv"
for cls in jss_1 jss_2; do
  for n in $(seq 1 45); do
    url="https://lmis.nerdcportals.com.ng/$cls/necurrdc/$n.pdf"
    f="$work/${cls}_$n.pdf"
    status="$(curl -L -sS --retry 1 --connect-timeout 20 --max-time 90 -A 'Mozilla/5.0' -w '%{http_code}' -o "$f" "$url" 2>/dev/null || echo 000)"
    bytes="$(stat -c '%s' "$f" 2>/dev/null || echo 0)"
    ispdf=no; sha=; pages=; title=; cover=; edition=
    if [[ "$status" == 200 ]] && head -c 5 "$f" | grep -q '^%PDF-'; then
      ispdf=yes; sha="$(sha256sum "$f" | awk '{print $1}')"
      pages="$(pdfinfo "$f" 2>/dev/null | awk -F': *' '/^Pages/{print $2}')"
      title="$(pdfinfo "$f" 2>/dev/null | awk -F': *' '/^Title/{print $2}')"
      pdftotext -f 1 -l 2 -layout "$f" "$work/${cls}_$n.cover.txt" 2>/dev/null
      cover="$(grep -v '^\s*$' "$work/${cls}_$n.cover.txt" 2>/dev/null | head -6 | tr -s ' ' | tr '\n' '|' )"
      edition="$(grep -o -i -E '(January|February|March|April|May|June|July|August|September|October|November|December) 20[0-9]{2}' "$work/${cls}_$n.cover.txt" 2>/dev/null | head -1)"
    fi
    q() { printf '"%s"' "$(printf '%s' "$1" | sed 's/"/""/g')"; }
    echo "$cls,$n,$url,$status,$bytes,$ispdf,$sha,$pages,$(q "$title"),$(q "$cover"),$(q "$edition")" >> "$csv"
    [[ "$ispdf" == yes ]] || rm -f "$f"
  done
done
# index page leads (hrefs mentioning jss), for subject-offering pages
curl -L -sS -A 'Mozilla/5.0' --max-time 60 https://lmis.nerdcportals.com.ng/ -o "$work/home.html" || true
grep -o -i -E 'href="[^"]*(jss|j1|j2)[^"]*"' "$work/home.html" 2>/dev/null | sort -u > "$out_dir/LMIS_HOME_JSS_LINKS.txt" || true
for p in jss1 jss2 j1_core j2_core jss_1 jss_2; do
  s="$(curl -L -sS -A 'Mozilla/5.0' --max-time 30 -o "$work/page_$p.html" -w '%{http_code}' "https://lmis.nerdcportals.com.ng/$p" || echo 000)"
  echo "$p,$s,$(stat -c '%s' "$work/page_$p.html" 2>/dev/null || echo 0)" >> "$out_dir/LMIS_OFFERING_PAGE_PROBE.csv"
done
echo "probe complete: $(grep -c ',200,' "$csv") HTTP 200 responses"
