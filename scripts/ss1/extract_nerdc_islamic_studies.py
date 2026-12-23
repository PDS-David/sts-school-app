#!/usr/bin/env python3
"""Verify the official NERDC SS1 Islamic Studies PDF and extract its pages in order."""
from __future__ import annotations

import argparse
import hashlib
import re
import subprocess
from pathlib import Path

SOURCE_URL = "https://lmis.nerdcportals.com.ng/sss_1/necurrdc/18.pdf"
EXPECTED_SHA256 = "eb2594e336bfb41022fd9a015b5f4d18189250d7b28a6917220a0c74b9e9da20"
EXPECTED_BYTES = 1824346
EXPECTED_PAGES = 34


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def run(command: list[str]) -> str:
    result = subprocess.run(command, check=True, text=True, capture_output=True)
    return result.stdout


def extract(pdf: Path, output: Path) -> None:
    if not pdf.is_file():
        raise SystemExit(f"PDF not found: {pdf}")
    if pdf.stat().st_size != EXPECTED_BYTES:
        raise SystemExit(f"Unexpected PDF byte size: {pdf.stat().st_size}")
    actual = digest(pdf)
    if actual != EXPECTED_SHA256:
        raise SystemExit(f"NERDC Islamic Studies PDF SHA-256 mismatch: {actual}")
    info = run(["pdfinfo", str(pdf)])
    page_match = re.search(r"^Pages:\s+(\d+)\s*$", info, re.MULTILINE)
    if not page_match or int(page_match.group(1)) != EXPECTED_PAGES:
        raise SystemExit(f"Expected {EXPECTED_PAGES} PDF pages; got {page_match.group(1) if page_match else 'no page count'}")
    output.parent.mkdir(parents=True, exist_ok=True)
    text_path = output.with_suffix(".txt")
    run(["pdftotext", "-layout", "-enc", "UTF-8", "-eol", "unix", str(pdf), str(text_path)])
    raw = text_path.read_text(encoding="utf-8", errors="replace")
    pages = raw.split("\f")
    # pdftotext emits one final form-feed sentinel. Remove exactly that
    # sentinel, but preserve a genuinely blank final PDF page.
    if pages and pages[-1] == "":
        pages.pop()
    if len(pages) != EXPECTED_PAGES:
        raise SystemExit(f"Expected {EXPECTED_PAGES} extracted pages; got {len(pages)}")
    lines = [
        "# NERDC SS1 Islamic Studies — verified source text extraction",
        "",
        "**Internal source-review artifact; not an approved lesson package or a verbatim republication.**",
        "",
        f"- Official PDF URL: {SOURCE_URL}",
        f"- PDF bytes: {pdf.stat().st_size}",
        f"- SHA-256: `{actual}`",
        f"- PDF pages: {len(pages)}",
        "- Extraction: Poppler `pdftotext -layout`; page order retained.",
        "- Limitations: diagrams, page geometry, colour, tables and embedded objects are not fully represented. Inspect rendered pages before lesson approval.",
        "- Religious content must be handled descriptively and respectfully; do not infer a learner's personal belief or identity from subject enrolment.",
        "",
    ]
    for number, page in enumerate(pages, 1):
        lines.extend([f"## PDF page {number}", "", page.strip(), ""])
    output.write_text("\n".join(lines), encoding="utf-8")
    text_path.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    extract(args.pdf, args.output)


if __name__ == "__main__":
    main()
