#!/usr/bin/env python3
"""Extract the pinned JSS2 English T1 school DOCX for source-level crosswalk review."""
from __future__ import annotations

import argparse
import hashlib
import io
import posixpath
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

EXPECTED_ARCHIVE_SHA256 = "c11ac3cc76b958f6b20f3ba21f44077a89ef4a82a192443fae5266f672076627"
EXPECTED_MEMBER_SHA256 = "093e4e4183a9a97b69f2cd490dd0cb476ff3f3a5284d54e9d5b95b37f10ff7c7"
MEMBER_SUFFIX = "JSS2 1ST TERM_/ENGLISH STUDIES.docx"
NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def paragraph_text(node: ET.Element) -> str:
    parts = []
    for child in node.iter():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "t":
            parts.append(child.text or "")
        elif tag == "tab":
            parts.append("    ")
        elif tag == "br":
            parts.append("\\n")
    return "".join(parts).strip()


def body_blocks(root: ET.Element) -> list[str]:
    body = root.find(".//w:body", NS)
    if body is None:
        raise SystemExit("DOCX document.xml has no body")
    blocks: list[str] = []
    for child in list(body):
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            value = paragraph_text(child)
            if value:
                blocks.append(value)
        elif tag == "tbl":
            for row in child.findall("w:tr", NS):
                cells = []
                for cell in row.findall("w:tc", NS):
                    paras = [paragraph_text(p) for p in cell.findall("w:p", NS)]
                    cells.append(" / ".join(x for x in paras if x))
                blocks.append("TABLE ROW | " + " | ".join(cells))
    return blocks


def extract(archive: Path, output: Path) -> None:
    archive_bytes = archive.read_bytes()
    archive_hash = sha256(archive_bytes)
    if archive_hash != EXPECTED_ARCHIVE_SHA256:
        raise SystemExit(f"Archive SHA-256 mismatch: {archive_hash}")
    with zipfile.ZipFile(archive) as outer:
        candidates = [name for name in outer.namelist() if name.endswith(MEMBER_SUFFIX)]
        if len(candidates) != 1:
            raise SystemExit(f"Expected one DOCX member ending {MEMBER_SUFFIX!r}; found {len(candidates)}")
        member_name = candidates[0]
        docx_bytes = outer.read(member_name)
    member_hash = sha256(docx_bytes)
    if member_hash != EXPECTED_MEMBER_SHA256:
        raise SystemExit(f"English T1 DOCX SHA-256 mismatch: {member_hash}")
    with zipfile.ZipFile(io.BytesIO(docx_bytes)) as docx:
        if "word/document.xml" not in docx.namelist():
            raise SystemExit("DOCX is missing word/document.xml")
        root = ET.fromstring(docx.read("word/document.xml"))
        blocks = body_blocks(root)
    if not blocks:
        raise SystemExit("No body text extracted from the English T1 DOCX")
    output_lines = [
        "# JSS 2 English Studies — First Term school source extraction",
        "",
        "**Status:** source transcription for comparison only; not a teacher-approved NERDC crosswalk.",
        "",
        f"- Original archive SHA-256: `{archive_hash}`",
        f"- DOCX member: `{member_name}`",
        f"- DOCX member SHA-256: `{member_hash}`",
        f"- Body paragraphs/table rows extracted: {len(blocks)}",
        "- Extraction method: WordprocessingML body paragraphs and table rows in document order.",
        "- Limitation: embedded images, page layout, comments, tracked changes, headers/footers and text in embedded objects are not represented.",
        "",
    ]
    for index, block in enumerate(blocks, 1):
        if block.startswith("TABLE ROW | "):
            output_lines.append(f"{index:03d}. {block}")
        else:
            output_lines.append(f"{index:03d}. {block}")
    output_lines.extend([
        "",
        "## Review notes",
        "",
        "- Compare each source section to the official NERDC JSS2 English Studies topic register before assigning equivalence.",
        "- The source is a school e-note and its week labels are not assumed to be NERDC topic numbers.",
        "- Preserve the original sequence and any unclear or incomplete section for teacher review.",
        "",
    ])
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("\n".join(output_lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    extract(args.archive, args.output)


if __name__ == "__main__":
    main()
