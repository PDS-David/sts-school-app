#!/usr/bin/env bash
set -euo pipefail

root="${RUNNER_TEMP:-/tmp}/nerdc-primary45-discovery"
out_dir="docs/curriculum/inventory-evidence/primary4-primary5-official-toc"
manifest="docs/curriculum/inventory-evidence/NERDC_PRIMARY4_PRIMARY5_PORTAL_DISCOVERY.csv"
mkdir -p "$root" "$out_dir"
printf 'class,file_id,folder,subject_label,edition,pdf_pages,file_bytes,sha256,source_url,toc_extract\n' > "$manifest"
declare -A seen_sha

for class in 4 5; do
  for file_id in $(seq 1 25); do
    found=0
    for folder in necurrdc web; do
      pdf="$root/P${class}_${folder}_${file_id}.pdf"
      url="https://lmis.nerdcportals.com.ng/pry_${class}/${folder}/${file_id}.pdf"
      status="$(curl -L -sS --retry 1 --connect-timeout 8 --max-time 45 -A 'Mozilla/5.0' -w '%{http_code}' -o "$pdf" "$url" || true)"
      if [[ "$status" != "200" ]] || ! head -c 5 "$pdf" | grep -q '^%PDF-'; then
        rm -f "$pdf"
        continue
      fi

      sha="$(sha256sum "$pdf" | awk '{print $1}')"
      if [[ -n "${seen_sha[$sha]:-}" ]]; then
        rm -f "$pdf"
        found=1
        break
      fi
      seen_sha[$sha]=1
      bytes="$(stat -c '%s' "$pdf")"
      pages="$(pdfinfo "$pdf" | awk '/^Pages:/ {print $2; exit}')"
      first_pages="$(pdftotext -f 1 -l 6 -layout "$pdf" - 2>/dev/null || true)"
      subject="$(printf '%s\n' "$first_pages" | grep -iE 'ENGLISH STUDIES|MATHEMATICS|YORUBA|IGBO|HAUSA|BASIC SCIENCE AND TECHNOLOGY|BASIC DIGITAL LITERACY|PHYSICAL[ &]+HEALTH EDUCATION|ISLAMIC STUDIES|CHRISTIAN RELIGIOUS STUDIES|NIGERIAN HISTORY|SOCIAL AND CITIZENSHIP STUDIES|CULTURAL[ &]+CREATIVE ARTS|PRE-VOCATIONAL STUDIES|FRENCH|ARABIC LANGUAGE' | head -1 | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' || true)"
      edition="$(printf '%s\n' "$first_pages" | grep -ioE 'September[, ]+2025|October[, ]+2025|September[, ]+2026' | head -1 | tr -s ' ' || true)"
      toc_file="$out_dir/P${class}_${folder}_${file_id}.txt"
      python3 - "$pdf" "$toc_file" <<'PY'
import re, subprocess, sys
pdf, output = sys.argv[1:]
text = subprocess.check_output(["pdftotext", "-layout", pdf, "-"], text=True, errors="replace")
match = re.search(r"TABLE\s+OF\s+CONTENTS(.*?)(?:\f|\n\s*(?:BASIC|ENGLISH|MATHEMATICS|YORUBA|IGBO|HAUSA|ISLAMIC|CHRISTIAN).{0,100}CURRICULUM)", text, re.I | re.S)
if match:
    lines = [line.rstrip() for line in match.group(1).splitlines() if line.strip()]
    excerpt = "\n".join(lines[:120]).strip()
else:
    excerpt = "TOC_HEADING_NOT_FOUND"
with open(output, "w", encoding="utf-8") as f:
    f.write(excerpt + "\n")
PY
      escaped_toc="$toc_file"
      printf '"Primary %s",%s,%s,"%s","%s",%s,%s,%s,%s,%s\n' "$class" "$file_id" "$folder" "${subject//\"/\"\"}" "${edition//\"/\"\"}" "$pages" "$bytes" "$sha" "$url" "$escaped_toc" >> "$manifest"
      rm -f "$pdf"
      found=1
      break
    done
    sleep 0.15
  done
done
