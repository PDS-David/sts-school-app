#!/usr/bin/env bash
# Identification LEADS for probed candidate PDFs. Discovery only: never marks a source verified.
set -uo pipefail
probe="${1:?probe csv}"; out="${2:?output csv}"; work="${3:?work dir}"
mkdir -p "$work"
echo 'class,n,url,sha256,pages,text_chars_p1_8,class_hint,subject_lines_p1_8,ocr_cover_lines' > "$out"
q() { printf '"%s"' "$(printf '%s' "$1" | sed 's/"/""/g')"; }
tail -n +2 "$probe" | awk -F, '$6=="yes"{print $1","$2","$3","$7}' | while IFS=, read -r cls n url sha; do
  f="$work/${cls}_$n.pdf"
  curl -L -sS --max-time 120 -A 'Mozilla/5.0' -o "$f" "$url" || continue
  [[ "$(sha256sum "$f" | awk '{print $1}')" == "$sha" ]] || { echo "sha drift $cls $n" >&2; continue; }
  pages="$(pdfinfo "$f" | awk -F': *' '/^Pages/{print $2}')"
  pdftotext -f 1 -l 8 -layout "$f" "$work/t.txt" 2>/dev/null
  chars="$(wc -c < "$work/t.txt")"
  hint="$(grep -o -i -E '(JSS|JUNIOR SECONDARY( SCHOOL)?) *[123]|PRIMARY *[1-6]' "$work/t.txt" | sort | uniq -c | sort -rn | head -2 | tr -s ' ' | tr '\n' ';')"
  subj="$(grep -i -E '(FOR (JSS|JUNIOR)|CURRICULUM|STUDIES|LANGUAGE|SCIENCE|ARTS|TECHNOLOG|MATHEMATICS|EDUCATION|FRENCH|ARABIC|TRADE|FARMING|COSMETOLOGY|FASHION|HORTICULTURE|SOLAR|GSM|IGBO)' "$work/t.txt" | tr -s ' ' | sed 's/^ //' | awk 'length<90' | head -8 | tr '\n' '|')"
  ocr=
  pdftoppm -f 1 -l 2 -r 150 -png "$f" "$work/cov" 2>/dev/null
  for img in "$work"/cov-*.png; do [[ -f "$img" ]] && ocr="$ocr$(tesseract "$img" - 2>/dev/null | grep -v '^\s*$' | head -8 | tr -s ' ' | tr '\n' '|')"; done
  rm -f "$work"/cov-*.png "$f"
  echo "$cls,$n,$url,$sha,$pages,$chars,$(q "$hint"),$(q "$subj"),$(q "$ocr")" >> "$out"
done
echo "identification leads: $(($(wc -l < "$out")-1)) rows"
