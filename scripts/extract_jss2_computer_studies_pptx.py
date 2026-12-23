#!/usr/bin/env python3
"""Extract the exact JSS2 Computer Studies T1 PPTX from the pinned source ZIP.

This is a loss-minimising text extraction for source review, not a curriculum
compiler and not an approval/import step. Slide order follows presentation.xml.
Paragraphs and table-cell boundaries are retained in the Markdown output.
"""
from __future__ import annotations

import argparse
import hashlib
import posixpath
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

EXPECTED_ARCHIVE_SHA256 = "c11ac3cc76b958f6b20f3ba21f44077a89ef4a82a192443fae5266f672076627"
EXPECTED_MEMBER_SHA256 = "055791a007d36d0a3b8217821a293fcdc6874b855563ffba72649c26554ba77c"
MEMBER_SUFFIX = "JSS2 1ST TERM_/E- note Jss 2.pptx"
NS = {
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def ordered_slides(zf: zipfile.ZipFile) -> list[str]:
    names = set(zf.namelist())
    presentation = ET.fromstring(zf.read("ppt/presentation.xml"))
    rels = ET.fromstring(zf.read("ppt/_rels/presentation.xml.rels"))
    targets = {r.attrib["Id"]: r.attrib["Target"] for r in rels.findall("rel:Relationship", NS)}
    ordered: list[str] = []
    slide_list = presentation.find("p:sldIdLst", NS)
    if slide_list is not None:
        for item in list(slide_list):
            rid = item.attrib.get(f"{{{NS['r']}}}id")
            target = targets.get(rid or "")
            if not target:
                continue
            member = posixpath.normpath(posixpath.join("ppt", target))
            if member in names and re.fullmatch(r"ppt/slides/slide\d+\.xml", member):
                ordered.append(member)
    if ordered:
        return ordered
    return sorted(
        (n for n in names if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)),
        key=lambda n: int(re.search(r"slide(\d+)", n).group(1)),
    )


def paragraph_text(node: ET.Element) -> str:
    return "".join(t.text or "" for t in node.findall(".//a:t", NS)).strip()


def shape_lines(shape: ET.Element) -> list[str]:
    tag = shape.tag.rsplit("}", 1)[-1]
    lines: list[str] = []
    if tag == "sp":
        tx = shape.find("p:txBody", NS)
        if tx is not None:
            for para in tx.findall("a:p", NS):
                value = paragraph_text(para)
                if value:
                    lines.append(value)
    elif tag == "graphicFrame":
        table = shape.find(".//a:tbl", NS)
        if table is not None:
            for row in table.findall("a:tr", NS):
                cells = []
                for cell in row.findall("a:tc", NS):
                    values = [paragraph_text(p) for p in cell.findall("a:txBody/a:p", NS)]
                    cells.append(" / ".join(v for v in values if v))
                lines.append("TABLE ROW | " + " | ".join(cells))
    elif tag == "grpSp":
        for child in list(shape):
            lines.extend(shape_lines(child))
    return lines


def extract(archive: Path, output: Path) -> None:
    archive_bytes = archive.read_bytes()
    archive_hash = sha256(archive_bytes)
    if archive_hash != EXPECTED_ARCHIVE_SHA256:
        raise SystemExit(f"Archive SHA-256 mismatch: {archive_hash}")
    with zipfile.ZipFile(archive) as outer:
        candidates = [n for n in outer.namelist() if n.endswith(MEMBER_SUFFIX)]
        if len(candidates) != 1:
            raise SystemExit(f"Expected exactly one source member ending {MEMBER_SUFFIX!r}; found {len(candidates)}")
        member_name = candidates[0]
        pptx_bytes = outer.read(member_name)
    member_hash = sha256(pptx_bytes)
    if member_hash != EXPECTED_MEMBER_SHA256:
        raise SystemExit(f"PPTX SHA-256 mismatch: {member_hash}")
    import io
    with zipfile.ZipFile(io.BytesIO(pptx_bytes)) as pptx:
        slides = ordered_slides(pptx)
        if len(slides) != 94:
            raise SystemExit(f"Expected 94 slides; found {len(slides)}")
        blocks = [
            "# JSS 2 Computer Studies — First Term source text extraction",
            "",
            "**Status:** source extraction for review only. This is not a teacher-approved lesson package and is not import-ready.",
            "",
            f"- Original archive SHA-256: `{archive_hash}`",
            f"- PPTX member: `{member_name}`",
            f"- PPTX member SHA-256: `{member_hash}`",
            f"- Slides in presentation order: {len(slides)}",
            "- Extraction method: PowerPoint Open XML text paragraphs and table rows; slide order read from presentation relationships.",
            "- Limitation: images, diagrams, animations, audio/video, embedded objects, and visual layout are not represented by this text extraction. Inspect original slides for those elements before drafting practical lessons.",
            "",
        ]
        total_paragraphs = 0
        for index, slide_name in enumerate(slides, 1):
            root = ET.fromstring(pptx.read(slide_name))
            tree = root.find(".//p:spTree", NS)
            lines: list[str] = []
            if tree is not None:
                for shape in list(tree):
                    lines.extend(shape_lines(shape))
            blocks.extend([f"## Slide {index:02d}", ""])
            if lines:
                total_paragraphs += len(lines)
                blocks.extend(f"- {line}" for line in lines)
            else:
                blocks.append("_No extractable text; inspect the original slide for visual content._")
            blocks.append("")
        blocks.extend([
            "## Extraction accounting",
            "",
            f"- Slides processed: {len(slides)}",
            f"- Text paragraphs/table rows emitted: {total_paragraphs}",
            "- Empty slides are explicitly represented above; no slide was silently dropped.",
            "- Before converting this source into student lessons, reconcile its 12-week scheme with each lesson slide, preserve the exact objectives, and obtain subject-lead review.",
            "",
        ])
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("\n".join(blocks), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    extract(args.archive, args.output)


if __name__ == "__main__":
    main()
