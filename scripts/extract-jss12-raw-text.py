#!/usr/bin/env python3
"""Page-level raw text for each manifest source. Re-verifies SHA-256 before extraction. Text layer first; OCR only for pages with no text."""
import csv, hashlib, pathlib, subprocess, sys, urllib.request, tempfile
root = pathlib.Path(sys.argv[1]); out = root / 'extraction/raw-text'; out.mkdir(parents=True, exist_ok=True)
rows = list(csv.DictReader(open(root / 'JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv', newline='')))
log = [['class','subject_id','pdf_pages','pages_text_layer','pages_ocr','pages_empty','sha256_rechecked','txt_file']]
def run(*a): return subprocess.run(a, capture_output=True, text=True).stdout
for r in rows:
    req = urllib.request.Request(r['source_url'], headers={'User-Agent': 'Mozilla/5.0'})
    data = urllib.request.urlopen(req, timeout=180).read()
    ok = hashlib.sha256(data).hexdigest() == r['sha256'] and str(len(data)) == r['bytes']
    if not ok: print('HASH/SIZE MISMATCH', r['class'], r['subject_id'], file=sys.stderr); log.append([r['class'], r['subject_id'], '', '', '', '', 'MISMATCH', '']); continue
    with tempfile.TemporaryDirectory() as td:
        pdf = pathlib.Path(td) / 'a.pdf'; pdf.write_bytes(data)
        n = int(r['pdf_pages']); parts = []; t = o = e = 0
        for p in range(1, n + 1):
            txt = run('pdftotext', '-f', str(p), '-l', str(p), '-layout', str(pdf), '-')
            method = 'text'
            if len(txt.strip()) < 40:
                png = pathlib.Path(td) / f'p{p}'
                subprocess.run(['pdftoppm', '-f', str(p), '-l', str(p), '-r', '200', '-png', str(pdf), str(png)], capture_output=True)
                img = next(pathlib.Path(td).glob(f'p{p}-*.png'), None)
                txt = run('tesseract', str(img), '-', '--psm', '6') if img else ''
                if img: img.unlink()
                method = 'ocr' if txt.strip() else 'empty'
            t += method == 'text'; o += method == 'ocr'; e += method == 'empty'
            parts.append(f'=== PDF_PAGE {p} | {method} ===\n{txt.rstrip()}\n')
    name = f"{r['class']}_{r['subject_id']}.txt"
    (out / name).write_text('\n'.join(parts), encoding='utf-8')
    log.append([r['class'], r['subject_id'], n, t, o, e, 'OK', name]); print(name, n, t, o, e)
with open(root / 'extraction/RAW_TEXT_EXTRACTION_LOG.csv', 'w', newline='') as h: csv.writer(h, lineterminator='\n').writerows(log)
