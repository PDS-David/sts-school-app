#!/usr/bin/env python3
"""Download and fingerprint the official NERDC SS1 Home Management PDF, then extract page text."""
from __future__ import annotations

import argparse
import hashlib
import re
import subprocess
from pathlib import Path

SOURCE_URL = "https://lmis.nerdcportals.com.ng/sss_1/necurrdc/27.pdf"
EXPECTED_SHA256 = "579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633"
EXPECTED_BYTES = 2348702
EXPECTED_PAGES = 60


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
        raise SystemExit(f"NERDC Home Management PDF SHA-256 mismatch: {actual}")
    info = run(["pdfinfo", str(pdf)])
    page_match = re.search(r"^Pages:\s+(\d+)\s*$", info, re.MULTILINE)
    if not page_match or int(page_match.group(1)) != EXPECTED_PAGES:
        raise SystemExit(f"Expected {EXPECTED_PAGES} PDF pages; pdfinfo returned: {page_match.group(1) if page_match else 'no page count'}")
    output.parent.mkdir(parents=True, exist_ok=True)
    text_path = output.with_suffix(".txt")
    run(["pdftotext", "-layout", "-enc", "UTF-8", "-eol", "unix", str(pdf), str(text_path)])
    raw = text_path.read_text(encoding="utf-8", errors="replace")
    pages = raw.split("\f")
    while pages and not pages[-1].strip():
        pages.pop()
    if len(pages) != EXPECTED_PAGES:
        raise SystemExit(f"Expected {EXPECTED_PAGES} extracted pages; got {len(pages)}")
    lines = [
        "# NERDC SS1 Home Management — verified source text extraction",
        "",
        "**Internal source-review artifact; not an approved lesson package or a verbatim republication.**",
        "",
        f"- Official PDF URL: {SOURCE_URL}",
        f"- PDF bytes: {pdf.stat().st_size}",
        f"- SHA-256: `{actual}`",
        f"- PDF pages: {len(pages)}",
        "- Extraction: Poppler `pdftotext -layout`; page order retained.",
        "- Limitations: diagrams, colour, page geometry, images and embedded objects are not represented. Inspect rendered pages for tables/figures before lesson approval.",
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
