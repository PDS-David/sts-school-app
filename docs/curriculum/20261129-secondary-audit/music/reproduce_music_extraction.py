#!/usr/bin/env python3
"""Reproduce the JSS 3 First Term Music (Alpha term) row extraction from the ORIGINAL RTF.

Usage:  python3 reproduce_music_extraction.py <path-to-JSS3_Alpha_term_music_Enote.rtf> [out_dir]

Needs: LibreOffice (soffice), pandoc, python-docx. Read-only on the RTF; writes only to out_dir.
Anchors provenance on the RTF sha-256 and on extracted text. The converted DOCX is NOT
byte-reproducible (zip timestamps differ between runs), so its hash is informational only.
"""
import csv, hashlib, re, subprocess, sys, tempfile, unicodedata, shutil
from pathlib import Path

RTF_SHA256 = "23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8"
EXPECTED_DOCX_SHA256 = "2556cd7036933ea9e3211652c5fb75054c9fdfd9bc4ee2bf4177f764eab67c3a"  # repo EXPECTED_SOURCES.csv; NOT produced here
WEEKS = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT"]

def sha(b): return hashlib.sha256(b).hexdigest()
def norm(s): return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", s)).strip()

def main():
    rtf = Path(sys.argv[1]); out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(tempfile.mkdtemp())
    out.mkdir(parents=True, exist_ok=True)
    raw = rtf.read_bytes(); rtf_sha = sha(raw)
    if rtf_sha != RTF_SHA256:
        sys.exit(f"RTF hash mismatch: got {rtf_sha}, expected {RTF_SHA256}")
    work = Path(tempfile.mkdtemp()); shutil.copy(rtf, work / "src.rtf")
    subprocess.run(["soffice", "--headless", "--convert-to", "docx:MS Word 2007 XML", "--outdir", str(work), str(work / "src.rtf")], check=True, capture_output=True)
    docx_path = work / "src.docx"; docx_sha = sha(docx_path.read_bytes())
    ver = subprocess.run(["soffice", "--version"], capture_output=True, text=True).stdout.strip()
    # Extraction A: pandoc straight from the RTF (independent of the LibreOffice conversion)
    txt = subprocess.run(["pandoc", "-f", "rtf", "-t", "plain", "--wrap=none", str(rtf)], check=True, capture_output=True, text=True).stdout
    # Extraction B: python-docx on the converted DOCX
    import docx
    paras = [p.text.strip() for p in docx.Document(str(docx_path)).paragraphs]

    def blocks_from_lines(lines):
        idx = [(i, l.strip()) for i, l in enumerate(lines) if re.fullmatch(r"WEEK\s+(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT)", l.strip())]
        res = []
        for k, (i, label) in enumerate(idx):
            end = idx[k + 1][0] if k + 1 < len(idx) else len(lines)
            body = [l.strip() for l in lines[i + 1:end] if l.strip()]
            res.append((norm(label), body))
        return res
    A = blocks_from_lines(txt.splitlines()); B = blocks_from_lines(paras)
    assert len(A) == len(B) == 8, (len(A), len(B))
    rows = []
    for n, ((la, ba), (lb, bb)) in enumerate(zip(A, B), 1):
        ta, tb = norm(ba[0]), norm(bb[0])
        body_a = norm(" ".join(ba[1:]))
        rows.append({
            "class_name": "JSS 3", "subject": "Music", "term": "1st Term", "order_index_within_file": n,
            "source_week": la, "topic_title": tb, "title_agrees_pandoc_vs_libreoffice": str(ta == tb).upper(),
            "title_pandoc_rtf": ta, "body_chars_pandoc_rtf": len(body_a), "body_sha256_pandoc_rtf_normalized": sha(body_a.lower().encode()),
            "source_file": "JSS3_Alpha_term_music_Enote.rtf", "source_rtf_sha256": rtf_sha,
            "status": "RTF-VERIFIED; NOT IMPORTED; conversion route awaiting owner approval"})
    with open(out / "JSS3_music_first_term_rtf_rows.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    shutil.copy(docx_path, out / "JSS3_Alpha_term_music_Enote.CONVERTED_FROM_RTF.docx")
    print(f"rtf_sha256={rtf_sha}\nconverted_docx_sha256={docx_sha} (informational; not stable across runs)\nexpected_repo_docx_sha256={EXPECTED_DOCX_SHA256} (NOT produced by this conversion)\nconverter={ver}\nrows={len(rows)} title_agreement={sum(r['title_agrees_pandoc_vs_libreoffice']=='TRUE' for r in rows)}/8")
if __name__ == "__main__": main()
