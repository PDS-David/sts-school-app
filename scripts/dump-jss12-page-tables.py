#!/usr/bin/env python3
"""Structured page dump (printed page number, header lines, table cells) for every manifest source.
Evidence for a local parser; not an approved extraction. Re-verifies SHA-256 first."""
import csv, hashlib, io, json, pathlib, re, sys, urllib.request
import pdfplumber
root = pathlib.Path(sys.argv[1]); out = root / 'extraction/page-tables'; out.mkdir(parents=True, exist_ok=True)
rows = list(csv.DictReader(open(root / 'JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv', newline='')))
PAGENUM = re.compile(r'^(?:\d{1,3}|[ivxlcIVXLC]{1,6})$')
for r in rows:
    data = urllib.request.urlopen(urllib.request.Request(r['source_url'], headers={'User-Agent': 'Mozilla/5.0'}), timeout=180).read()
    assert hashlib.sha256(data).hexdigest() == r['sha256'], r
    doc = {'class': r['class'], 'subject_id': r['subject_id'], 'sha256': r['sha256'], 'pages': []}
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for i, page in enumerate(pdf.pages, 1):
            words = page.extract_words(keep_blank_chars=False, use_text_flow=False)
            rec = {'pdf_page': i, 'width': round(page.width), 'height': round(page.height), 'n_words': len(words)}
            if not words:
                rec['no_text_layer'] = True; doc['pages'].append(rec); continue
            bottom = [w for w in words if w['top'] > page.height * 0.88 and PAGENUM.match(w['text'])]
            rec['printed_page'] = bottom[-1]['text'] if bottom else None
            if i >= 12:
                tables = page.find_tables()
                first_top = min((t.bbox[1] for t in tables), default=None)
                head = [w for w in words if first_top is not None and w['bottom'] <= first_top + 2] if first_top else []
                lines = {}
                for w in head: lines.setdefault(round(w['top'] / 4), []).append(w)
                rec['header_lines'] = [' '.join(x['text'] for x in sorted(v, key=lambda x: x['x0'])) for k, v in sorted(lines.items())]
                rec['tables'] = [[[(c or '').strip() for c in row] for row in t.extract()] for t in tables]
            doc['pages'].append(rec)
    (out / f"{r['class']}_{r['subject_id']}.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(r['class'], r['subject_id'], len(doc['pages']), sum(1 for p in doc['pages'] if p.get('tables')))
