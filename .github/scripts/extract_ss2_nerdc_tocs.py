#!/usr/bin/env python3
"""Extract only front-matter contents pages from the owner-provided SS2 PDFs."""
from __future__ import annotations
import hashlib, json, re
from pathlib import Path
import fitz
ROOT = Path("docs/curriculum/secondary/ss2/nerdc-2025")
OUT = Path("docs/curriculum/secondary/ss2")
HEADING = re.compile(r"\b(contents|table\s+of\s+contents|table\s+of\s+content)\b", re.I)

def main() -> None:
    records = []
    for pdf in sorted(ROOT.glob("*.pdf")):
        raw = pdf.read_bytes()
        doc = fitz.open(stream=raw, filetype="pdf")
        candidates = [i for i in range(min(len(doc), 40)) if HEADING.search(doc[i].get_text("text", sort=True))]
        selected = set()
        for index in candidates:
            selected.update(range(index, min(index + 3, len(doc), 40)))
        for index in range(min(len(doc), 25)):
            text = doc[index].get_text("text", sort=True).strip()
            lines = [line for line in text.splitlines() if line.strip()]
            row_hits = sum(bool(re.search(r"(?:\.{2,}|\s{2,})\s*\d{1,3}\s*$", line)) for line in lines)
            if row_hits >= 3:
                selected.add(index)
        pages = [{"pdf_page": i + 1, "text": doc[i].get_text("text", sort=True).strip()} for i in sorted(selected)]
        records.append({
            "filename": pdf.name, "sha256": hashlib.sha256(raw).hexdigest(),
            "bytes": len(raw), "pdf_pages": len(doc),
            "candidate_heading_pages": [i + 1 for i in candidates],
            "extracted_pages": pages,
            "extraction_status": "TEXT_EXTRACTED" if any(p["text"] for p in pages) else "NO_TEXT_OCR_REQUIRED",
            "term_allocation": "NOT_ASSIGNED",
        })
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "SS2_TOC_SOURCE_TEXT.json").write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = ["# SS2 NERDC PDF contents-page extraction", "",
             "Automated extraction for review only; no topic approval, term inference or student activation.", ""]
    for r in records:
        lines += [f"## {r['filename']}", "", f"- SHA-256: {r['sha256']}",
                  f"- PDF pages: {r['pdf_pages']}",
                  f"- Candidate heading pages: {r['candidate_heading_pages'] or 'not detected'}",
                  f"- Status: {r['extraction_status']}", ""]
        for p in r["extracted_pages"]:
            lines += [f"### PDF page {p['pdf_page']}", "", "    " + p["text"].replace("\n", "\n    "), ""]
    (OUT / "SS2_TOC_SOURCE_TEXT.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({"pdf_count": len(records),
        "text_extracted": sum(r["extraction_status"] == "TEXT_EXTRACTED" for r in records),
        "ocr_required": sum(r["extraction_status"] == "NO_TEXT_OCR_REQUIRED" for r in records)}, indent=2))
if __name__ == "__main__":
    main()

# Keep the generated catalogue source-only; topic approval remains a separate review step.
