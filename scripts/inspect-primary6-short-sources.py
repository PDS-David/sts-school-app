#!/usr/bin/env python3
"""Extract original source context around every short Primary 6 topic reference."""
import argparse
import csv
import io
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "docs/curriculum/source-archives/primary/BASIC_SIX-20260507T065850Z-3-001.zip"
REGISTER = ROOT / "docs/curriculum/primary6/P6_SHORT_SOURCE_REFERENCES_20261225.csv"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def norm(value):
    return re.sub(r"\s+", " ", value or "").strip()


def docx_text(payload):
    with zipfile.ZipFile(io.BytesIO(payload)) as doc:
        root = ET.fromstring(doc.read("word/document.xml"))
    return norm(" ".join(node.text or "" for node in root.iter(W + "t")))


def clean_title(value):
    value = norm(value).strip(" :")
    words = value.split()
    for width in range(1, len(words) // 2 + 1):
        if len(words) == width * 2 and [word.casefold() for word in words[:width]] == [word.casefold() for word in words[width:]]:
            return " ".join(words[:width])
    return value


def all_positions(text, term):
    positions = []
    start = 0
    while term and (position := text.casefold().find(term.casefold(), start)) >= 0:
        positions.append(position)
        start = position + max(1, len(term))
    return positions


def doc_text(payload, suffix):
    # Several legacy files are DOCX ZIP containers with a historical .doc suffix.
    if suffix == ".docx" or payload.startswith(b"PK\x03\x04"):
        return docx_text(payload)
    if not shutil.which("antiword"):
        raise SystemExit("antiword is required to inspect original .doc files")
    with tempfile.NamedTemporaryFile(suffix=".doc") as handle:
        handle.write(payload)
        handle.flush()
        try:
            result = subprocess.run(["antiword", "-w", "0", handle.name], capture_output=True, text=True, errors="replace", check=True)
        except subprocess.CalledProcessError as antiword_error:
            if not shutil.which("catdoc"):
                raise SystemExit(f"antiword could not read a registered .doc source: {(antiword_error.stderr or antiword_error.stdout or str(antiword_error)).strip()}")
            result = subprocess.run(["catdoc", handle.name], capture_output=True, text=True, errors="replace", check=True)
    return norm(result.stdout)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    rows = list(csv.DictReader(REGISTER.open(encoding="utf-8-sig", newline="")))
    with zipfile.ZipFile(ARCHIVE) as archive:
        names = [name for name in archive.namelist() if name.lower().endswith((".doc", ".docx"))]
        by_basename = {}
        for name in names:
            by_basename.setdefault(name.rsplit("/", 1)[-1], []).append(name)
        cache = {}
        output = []
        for row in rows:
            basename = row["source_file"]
            matches = by_basename.get(basename, [])
            if len(matches) != 1:
                raise SystemExit(f"Expected exactly one source member for {basename}; found {matches}")
            member = matches[0]
            if member not in cache:
                try:
                    cache[member] = doc_text(archive.read(member), Path(member).suffix.lower())
                except subprocess.CalledProcessError as error:
                    detail = (error.stderr or error.stdout or str(error)).strip()
                    raise SystemExit(f"Original Word source extraction failed for {member}: {detail}")
            text = cache[member]
            title = clean_title(row["title"])
            reference = norm(row["source_reference"])
            positions = all_positions(text, title) if len(title) >= 5 else []
            contexts = [
                text[max(0, position - 180):min(len(text), position + 1000)]
                for position in positions[:8]
            ]
            alternative_matches = []
            if not positions:
                # Search every other registered Primary 6 source document before
                # treating a topic as an unmatched or misattributed reference.
                for candidate_member in names:
                    if candidate_member == member:
                        continue
                    if candidate_member not in cache:
                        cache[candidate_member] = doc_text(archive.read(candidate_member), Path(candidate_member).suffix.lower())
                    candidate_positions = all_positions(cache[candidate_member], title) if len(title) >= 5 else []
                    if candidate_positions:
                        alternative_matches.append({
                            "archive_member": candidate_member,
                            "occurrences": len(candidate_positions),
                            "context": cache[candidate_member][max(0, candidate_positions[0] - 160):candidate_positions[0] + 900],
                        })
            if positions:
                match_status = "FOUND_IN_REGISTERED_SOURCE_FILE"
            elif alternative_matches:
                match_status = "FOUND_IN_DIFFERENT_PRIMARY6_SOURCE_FILE"
            else:
                contexts = [text[:1000]]
                match_status = "NOT_FOUND_IN_ANY_PRIMARY6_SOURCE_FILE"
            output.append({
                "topic_id": int(row["topic_id"]),
                "subject": row["subject"],
                "term": row["term"],
                "title": row["title"],
                "source_file": basename,
                "archive_member": member,
                "source_reference": row["source_reference"],
                "match_status": match_status,
                "title_occurrences_in_original_source": len(positions),
                "source_contexts": contexts,
                "alternative_source_matches": alternative_matches,
            })
    report = {"class": "Primary 6", "shortReferenceRows": len(output), "sourceFilesInspected": len(cache), "method": "original DOCX XML text / antiword for original DOC", "productionWrites": False, "rows": output}
    rendered = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    print(rendered, end="")
    if args.report:
        args.report.write_text(rendered, encoding="utf-8")


if __name__ == "__main__":
    main()
