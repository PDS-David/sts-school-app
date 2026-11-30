#!/usr/bin/env bash
# Read-only. Fetches the official LMIS class pages linked from nerdc.gov.ng/content_manager/new_curriculum_home.html
# (pry_1 .. pry_6), records what each page actually links, and fingerprints any PDF it points at.
# No database access, no production import. Binaries are not kept; only hashes and extracted text are recorded.
set -uo pipefail
OUT="${1:-docs/curriculum/primary1-6/discovery-agent3}"; mkdir -p "$OUT/pages" "$OUT/toc-text"
BASE="https://lmis.nerdcportals.com.ng"
UA='Mozilla/5.0 (compatible; sts-curriculum-audit/1.0)'
PAGES="$OUT/LMIS_CLASS_PAGES.csv"; LINKS="$OUT/LMIS_CLASS_PAGE_LINKS.csv"; PDFS="$OUT/LMIS_PDF_FINGERPRINTS.csv"
echo 'class_page,url_tried,http_status,final_url,content_type,bytes,saved_as' > "$PAGES"
echo 'class_page,link_kind,link' > "$LINKS"
echo 'class_page,source_url,http_status,bytes,sha256,pdf_pages,pdf_title_metadata,first_heading_lines,retrieved_utc' > "$PDFS"
csvq() { printf '"%s"' "$(printf '%s' "$1" | tr '\r\n' '  ' | sed 's/"/""/g')"; }
for n in 1 2 3 4 5 6; do
  cls="pry_$n"
  for suffix in "" "/" "/index.php" "/index.html"; do
    u="$BASE/$cls$suffix"; f="$OUT/pages/${cls}${suffix//\//_}.html"
    meta="$(curl -L -sS --max-time 40 -A "$UA" -o "$f" -w '%{http_code}|%{url_effective}|%{content_type}|%{size_download}' "$u" 2>/dev/null || echo '000|||0')"
    IFS='|' read -r code eff ctype size <<<"$meta"
    echo "$cls,$u,$code,$(csvq "$eff"),$(csvq "$ctype"),$size,$f" >> "$PAGES"
    [[ "$code" == 200 ]] || { rm -f "$f"; continue; }
    grep -oiE "(href|src|action)=[\"'][^\"']+[\"']" "$f" | sed -E "s/^[a-z]+=[\"']//; s/[\"']$//" | sort -u | while read -r l; do
      case "$l" in *assets/css*|*assets/js*|*assets/images*|*assets/plugins*|\#*|javascript:*) continue;; esac
      echo "$cls,href,$(csvq "$l")" >> "$LINKS"
    done
    grep -oiE "[A-Za-z0-9_./:%-]+\.pdf" "$f" | sort -u | while read -r l; do echo "$cls,pdf_string,$(csvq "$l")" >> "$LINKS"; done
  done
done
# Fingerprint every distinct PDF reference found on any class page
sort -u "$LINKS" | awk -F, '$2=="href"||$2=="pdf_string"' | while IFS=, read -r cls kind link; do
  link="${link%\"}"; link="${link#\"}"
  case "$link" in *.pdf|*.PDF) ;; *) continue;; esac
  case "$link" in http*) url="$link";; /*) url="$BASE$link";; *) url="$BASE/$cls/$link";; esac
  t="$(mktemp)"; meta="$(curl -L -sS --max-time 120 -A "$UA" -o "$t" -w '%{http_code}|%{size_download}' "$url" 2>/dev/null || echo '000|0')"
  IFS='|' read -r code size <<<"$meta"
  if [[ "$code" == 200 ]] && head -c5 "$t" | grep -q '^%PDF-'; then
    sha="$(sha256sum "$t" | cut -d' ' -f1)"; pages="$(pdfinfo "$t" 2>/dev/null | awk '/^Pages:/{print $2}')"
    title="$(pdfinfo "$t" 2>/dev/null | sed -n 's/^Title:[ ]*//p')"
    head12="$(pdftotext -f 1 -l 2 -layout "$t" - 2>/dev/null | grep -v '^\s*$' | head -8 | tr '\n' '|')"
    stem="$(echo "$cls-$(basename "$url" .pdf)" | tr -c 'A-Za-z0-9_-' '_')"
    pdftotext -f 1 -l 12 -layout "$t" "$OUT/toc-text/${stem}_first12pages.txt" 2>/dev/null
    echo "$cls,$url,$code,$size,$sha,$pages,$(csvq "$title"),$(csvq "$head12"),$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$PDFS"
  else
    echo "$cls,$url,$code,$size,,,,\"not a PDF or not retrievable\",$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$PDFS"
  fi
  rm -f "$t"
done
echo "done"; wc -l "$PAGES" "$LINKS" "$PDFS"
