#!/usr/bin/env bash
# Discovery only. Saves raw HTML of LMIS index pages and every PDF link found; never marks anything verified.
set -u
OUT="${1:?out dir}"; mkdir -p "$OUT/html"
BASE="https://lmis.nerdcportals.com.ng"
CSV="$OUT/LMIS_INDEX_CRAWL.csv"; echo "url,http_status,bytes,sha256,note" > "$CSV"
fetch() { # url -> file
  local u="$1"; local f; f="$OUT/html/$(echo "$u" | sed 's#https\?://##; s#[^A-Za-z0-9._-]#_#g').html"
  local code; code=$(curl -sL -m 30 -A "Mozilla/5.0" -o "$f" -w "%{http_code}" "$u")
  echo "\"$u\",$code,$(wc -c <"$f"),$(sha256sum "$f" | cut -d' ' -f1)," >> "$CSV"; echo "$f $code"
}
seen=""
for p in "/" "/pry_4/" "/pry_1/" "/pry_2/" "/pry_3/" "/pry_5/" "/pry_6/" "/jss_1/" "/jss_2/" "/jss_3/" "/jss/" "/jss1/" "/jss2/" "/junior/" "/jss_1/necurrdc/" "/jss_2/necurrdc/" "/pry_4/necurrdc/"; do
  fetch "$BASE$p" >/dev/null
done
# follow same-host links found in saved pages (one level), record PDFs
grep -rhoE 'href="[^"#]+"' "$OUT/html" | sed 's/href="//; s/"$//' | sort -u > "$OUT/LMIS_LINKS_FOUND.txt"
while read -r l; do
  case "$l" in http*) u="$l";; /*) u="$BASE$l";; *) continue;; esac
  case "$u" in "$BASE"*) ;; *) continue;; esac
  echo "$seen" | grep -qF "|$u|" && continue; seen="$seen|$u|"
  fetch "$u" >/dev/null
done < "$OUT/LMIS_LINKS_FOUND.txt"
mkdir -p "$OUT/pages-txt"
for h in "$OUT"/html/*; do b=$(basename "$h"); { echo "### RAW (first 4000 bytes, escaped)"; head -c 4000 "$h" | sed 's/&/\&amp;/g; s/</\&lt;/g'; echo; echo "### URL-LIKE STRINGS"; grep -aoE "(https?://[^\"' <>)]+|[A-Za-z0-9_./-]+\.(pdf|php|js|json|html))" "$h" | sort -u; } > "$OUT/pages-txt/$b.txt"; done
echo "done: $(wc -l < "$CSV") rows"
