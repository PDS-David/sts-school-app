#!/usr/bin/env bash
# Pursue missing official sources: crawl same-host links and probe a wider URL range. DISCOVERY ONLY.
set -uo pipefail
out="${1:?output dir}"; work="${2:?work dir}"; mkdir -p "$out" "$work"
host=https://lmis.nerdcportals.com.ng
echo 'url,http_status,bytes,keyword_hits' > "$out/LMIS_CRAWL.csv"
kw='trade|solar|livestock|cosmetolog|beauty|hardware|gsm|horticulture|fashion|garment|french|arabic|igbo|jss|junior'
seen="$work/seen.txt"; : > "$seen"
queue=("$host/" "$host/robots.txt" "$host/sitemap.xml")
for depth in 1 2; do
  next=()
  for u in "${queue[@]}"; do
    grep -qxF "$u" "$seen" && continue; echo "$u" >> "$seen"
    f="$work/p_$(echo "$u" | md5sum | cut -c1-12).html"
    s="$(curl -L -sS -A 'Mozilla/5.0' --max-time 30 -o "$f" -w '%{http_code}' "$u" 2>/dev/null || echo 000)"
    hits="$(grep -o -i -E "$kw" "$f" 2>/dev/null | tr 'A-Z' 'a-z' | sort | uniq -c | sort -rn | head -8 | tr -s ' ' | tr '\n' ';')"
    echo "\"$u\",$s,$(stat -c '%s' "$f" 2>/dev/null || echo 0),\"$hits\"" >> "$out/LMIS_CRAWL.csv"
    [[ "$s" == 200 ]] || continue
    while read -r link; do
      case "$link" in http*://lmis.nerdcportals.com.ng*) l="$link";; /*) l="$host$link";; http*) continue;; \#*|"") continue;; *) l="$host/$link";; esac
      l="${l%%#*}"; case "$l" in *.png|*.jpg|*.jpeg|*.gif|*.css|*.js|*.svg|*.ico|*.woff*) continue;; esac
      next+=("$l")
    done < <(grep -o -i -E '(href|src)="[^"]+"' "$f" | sed -E 's/^[a-z]+="//; s/"$//' | sort -u)
  done
  queue=("${next[@]}")
done
echo 'class,n,url,http_status,is_pdf' > "$out/JSS1_JSS2_EXTENDED_PROBE.csv"
for cls in jss_1 jss_2; do
  for n in $(seq 46 120); do
    url="$host/$cls/necurrdc/$n.pdf"
    s="$(curl -L -sS -A 'Mozilla/5.0' --max-time 30 -r 0-7 -o "$work/h.bin" -w '%{http_code}' "$url" 2>/dev/null || echo 000)"
    pdf=no; [[ ( "$s" == 200 || "$s" == 206 ) ]] && head -c 5 "$work/h.bin" | grep -q '^%PDF-' && pdf=yes
    echo "$cls,$n,$url,$s,$pdf" >> "$out/JSS1_JSS2_EXTENDED_PROBE.csv"
  done
done
echo "crawled $(($(wc -l < "$out/LMIS_CRAWL.csv")-1)) pages; extended probe PDFs: $(grep -c ',yes$' "$out/JSS1_JSS2_EXTENDED_PROBE.csv")"
