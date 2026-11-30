#!/usr/bin/env bash
# Focused JSS1/JSS2 discovery audit. The candidate CSV is the source of viewer URLs.
# Regenerate and validate a compact URL/hash snapshot before pruning old generated HTML/text.
set -euo pipefail

OUT="${1:?out dir}"
BASE="https://lmis.nerdcportals.com.ng"
CANDIDATES="$(dirname "$OUT")/listing-candidates/LMIS_LISTING_CANDIDATES.csv"
TMP="$OUT/.focused-crawl"
mkdir -p "$OUT"
if [[ ! -s "$CANDIDATES" ]]; then
  echo "Missing candidate register: $CANDIDATES" >&2
  exit 1
fi
rm -rf "$TMP"
mkdir -p "$TMP"
URLS="$TMP/urls.txt"
CSV="$TMP/LMIS_INDEX_CRAWL.csv"
LINKS="$TMP/LMIS_LINKS_FOUND.txt"

# Include the four authoritative listing endpoints and only viewer links in the
# JSS1/JSS2 core/trade sets. Never follow arbitrary page links or static assets.
python3 - "$CANDIDATES" "$URLS" "$BASE" <<'PY'
import csv, re, sys
source, target, base = sys.argv[1:]
allowed = re.compile(r"^https://lmis\\.nerdcportals\\.com\\.ng/(?:jss_1|jss_2|j1_trades|j2_trades|viewer/(?:jss_1|jss_2|j1_trades|j2_trades)/[0-9]+)$")
urls = {
    f"{base}/jss_1", f"{base}/jss_2",
    f"{base}/j1_trades", f"{base}/j2_trades",
}
with open(source, newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        for field in ("listing_page", "href"):
            value = (row.get(field) or "").strip()
            if allowed.fullmatch(value):
                urls.add(value.rstrip("/"))
viewer_urls = [u for u in urls if "/viewer/" in u]
if len(viewer_urls) != 40:
    raise SystemExit(f"Expected 40 JSS1/JSS2 core+trade viewer URLs; found {len(viewer_urls)}")
with open(target, "w", encoding="utf-8") as f:
    for url in sorted(urls):
        f.write(url + "\n")
PY

printf 'url,http_status,bytes,sha256,note\n' > "$CSV"
: > "$LINKS"
viewer_expected=0
viewer_ok=0
while IFS= read -r url; do
  [[ -n "$url" ]] || continue
  printf '%s\n' "$url" >> "$LINKS"
  body="$TMP/body"
  code="$(curl -sSL -m 45 -A 'Mozilla/5.0' -o "$body" -w '%{http_code}' "$url" || true)"
  bytes="$(wc -c < "$body" | tr -d ' ')"
  hash="$(sha256sum "$body" | cut -d' ' -f1)"
  note="listing endpoint"
  if [[ "$url" == *"/viewer/"* ]]; then
    viewer_expected=$((viewer_expected + 1))
    note="JSS viewer endpoint"
    [[ "$code" == "200" ]] && viewer_ok=$((viewer_ok + 1))
  fi
  printf '"%s",%s,%s,%s,"%s"\n' "$url" "$code" "$bytes" "$hash" "$note" >> "$CSV"
done < "$URLS"

if [[ "$viewer_ok" -ne 40 || "$viewer_expected" -ne 40 ]]; then
  echo "Focused crawl validation failed: viewer HTTP 200 $viewer_ok/40 (expected 40)." >&2
  echo "Existing snapshots have been preserved." >&2
  exit 1
fi

# Only after the focused snapshot is complete and all 40 viewer routes validate,
# replace the broad, regenerable HTML and derived-text snapshot directories.
rm -rf "$OUT/html" "$OUT/pages-txt"
mv "$CSV" "$OUT/LMIS_INDEX_CRAWL.csv"
mv "$LINKS" "$OUT/LMIS_LINKS_FOUND.txt"
rm -rf "$TMP"
echo "Focused JSS1/JSS2 crawl complete: 40/40 viewer routes returned HTTP 200."
