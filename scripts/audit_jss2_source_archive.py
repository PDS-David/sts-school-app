#!/usr/bin/env python3
"""Read-only forensic audit of the committed JSS2 source archive."""
from __future__ import annotations
import argparse, csv, hashlib, io, json, re, subprocess, tempfile, zipfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
}
WEEK_RE = re.compile(r"\bWEEK\s*[:.\-]?\s*(?:\d{1,2}(?:\s*(?:&|AND|TO|\-)\s*\d{1,2})?|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE|THIRTEEN|FOURTEEN|FIFTEEN)\b", re.I)
TARGET_NAMES = (
    "ENGLISH STUDIES.docx", "english.js 2.docx", "jss 2 computer.doc",
    "PHE JS2.docx", "HOME ECONS JS 2.docx", " 2 MATHEMATICS.docx",
    "JSS 2 MATHEMATICS.docx", "ENOTE SOCIAL STUDIES JSS2 1ST TERM.docx",
    "BASIC SC 1STTERM.docx", "BASIC TECH.docx", "CIVIC.docx",
    "FINE ART.docx", "YORUBA.docx",
)

def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", value.casefold())

def read_docx(data: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(data)) as doc:
        root = ET.fromstring(doc.read("word/document.xml"))
    paragraphs = []
    for paragraph in root.findall(".//w:p", NS):
        parts = []
        for node in paragraph.iter():
            if node.tag == f"{{{NS['w']}}}t": parts.append(node.text or "")
            elif node.tag == f"{{{NS['w']}}}tab": parts.append("\t")
            elif node.tag == f"{{{NS['w']}}}br": parts.append("\n")
        value = "".join(parts).strip()
        if value: paragraphs.append(value)
    return "\n".join(paragraphs)

def read_doc(data: bytes, label: str) -> str:
    with tempfile.NamedTemporaryFile(suffix=".doc") as temp:
        temp.write(data); temp.flush()
        result = subprocess.run(["antiword", temp.name], capture_output=True, text=True, check=False)
    if result.returncode != 0:
        raise RuntimeError(f"antiword failed for {label}: {result.stderr[:500]}")
    return result.stdout

def read_pptx(data: bytes) -> list[dict]:
    with zipfile.ZipFile(io.BytesIO(data)) as ppt:
        names = [name for name in ppt.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", name)]
        names.sort(key=lambda name: int(re.search(r"slide(\d+)", name).group(1)))
        slides = []
        for name in names:
            root = ET.fromstring(ppt.read(name))
            text = [node.text or "" for node in root.findall(".//a:t", NS)]
            slides.append({"slide": int(re.search(r"slide(\d+)", name).group(1)), "text": "\n".join(x for x in text if x.strip())})
    return slides

def read_csv(path: Path) -> list[dict]:
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--root", type=Path, default=Path("."))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    root = args.root.resolve()
    archive_path = (root / args.archive).resolve() if not args.archive.is_absolute() else args.archive
    output = args.output if args.output.is_absolute() else root / args.output
    output.mkdir(parents=True, exist_ok=True)
    intake = root / "docs/curriculum/incoming/jss2"
    reconciliation = read_csv(intake / "source_reconciliation.csv")
    inventory = json.loads((intake / "import_ready/JSS2_import_rows.json").read_text(encoding="utf-8"))
    held = read_csv(intake / "import_ready/held_not_import_ready.csv")
    coverage = read_csv(intake / "subject_coverage_report.csv")
    topic_inventory_rows = read_csv(intake / "topic_inventory.csv")
    archive_bytes = archive_path.read_bytes()
    archive_hash = sha256(archive_bytes)
    sums = (root / "docs/curriculum/sources/SHA256SUMS").read_text(encoding="utf-8")
    expected_archive_hash = next(line.split()[0] for line in sums.splitlines() if line.strip().endswith("JSS2-original.zip"))
    archive = zipfile.ZipFile(io.BytesIO(archive_bytes))
    members = {info.filename: archive.read(info.filename) for info in archive.infolist() if not info.is_dir()}

    source_hash_checks = []
    for row in reconciliation:
        path = row["archive_path"]; data = members.get(path)
        actual_hash = sha256(data) if data is not None else None
        actual_size = len(data) if data is not None else None
        source_hash_checks.append({
            "archive_path": path, "expected_sha256": row["sha256"], "actual_sha256": actual_hash,
            "expected_bytes": int(row["size_bytes"]), "actual_bytes": actual_size,
            "match": data is not None and actual_hash == row["sha256"] and actual_size == int(row["size_bytes"]),
            "process_status": row["process_status"],
        })

    nested_zip_checks, nested_files = [], []
    for zip_path in [p for p in members if p.lower().endswith(".zip")]:
        nested = zipfile.ZipFile(io.BytesIO(members[zip_path])); file_count = 0
        for info in nested.infolist():
            if info.is_dir(): continue
            file_count += 1; inner_data = nested.read(info.filename)
            term_match = re.search(r"(1ST|2ND|3RD)\\s+TERM", Path(zip_path).name, re.I)
            term_key = term_match.group(1).upper() if term_match else None
            top_folder = next((row["term_folder"] for row in reconciliation
                               if term_key and term_key in row["term_folder"].upper()), None)
            top_candidates = [(path, data) for path, data in members.items()
                              if top_folder and path.startswith(f"JSS 2/{top_folder}/") and not path.lower().endswith(".zip")]
            nested_hash = sha256(inner_data)
            matching_top = next(((path, data) for path, data in top_candidates if sha256(data) == nested_hash), None)
            nested_files.append({
                "nested_archive": zip_path, "member": info.filename,
                "top_level_path": matching_top[0] if matching_top else None,
                "nested_sha256": nested_hash,
                "top_level_sha256": sha256(matching_top[1]) if matching_top else None,
                "relation": "identical" if matching_top else ("different" if top_candidates else "no_top_level_copy"),
            })
        nested_zip_checks.append({"archive": zip_path, "member_count": file_count, "zip_sha256": sha256(members[zip_path])})
    relation_counts = Counter(item["relation"] for item in nested_files)
    nested_zip_by_term = {}
    for zip_path in [p for p in members if p.lower().endswith(".zip")]:
        term = re.search(r"(1ST|2ND|3RD)\s+TERM", Path(zip_path).name, re.I)
        if term:
            nested_zip_by_term[term.group(1).upper()] = zipfile.ZipFile(io.BytesIO(members[zip_path]))
    nested_copy_checks = []
    for row in reconciliation:
        if row["archive_path"].lower().endswith(".zip"):
            continue
        term = re.search(r"(1ST|2ND|3RD)\\s+TERM", row["term_folder"], re.I)
        nested = nested_zip_by_term.get(term.group(1).upper()) if term else None
        expected_hash = row["nested_zip_copy_sha256"]
        matching_members = []
        if nested is not None and expected_hash:
            matching_members = [name for name in nested.namelist()
                                if not name.endswith("/") and sha256(nested.read(name)) == expected_hash]
        if row["nested_zip_copy_relation"] == "absent":
            nested_copy_checks.append({"archive_path": row["archive_path"], "expected_relation": "absent",
                                       "actual_matches": len(matching_members), "match": not matching_members})
        else:
            nested_copy_checks.append({
                "archive_path": row["archive_path"],
                "expected_relation": row["nested_zip_copy_relation"],
                "expected_sha256": expected_hash,
                "matching_nested_members": matching_members,
                "actual_sha256": expected_hash if matching_members else None,
                "match": len(matching_members) == 1,
            })
    nested_copy_mismatches = [item for item in nested_copy_checks if not item["match"]]

    row_counts = Counter((row["subject"], row["term_label"]) for row in inventory)
    subject_counts = Counter(row["subject"] for row in inventory)
    term_counts = Counter(row["term_label"] for row in inventory)
    coverage_checks = []
    for row in coverage:
        for key, term in (("T1_topics", "1st Term"), ("T2_topics", "2nd Term"), ("T3_topics", "3rd Term")):
            actual = row_counts[(row["subject"], term)]; expected = int(row[key])
            coverage_checks.append({"subject": row["subject"], "term": term, "expected": expected, "actual": actual, "match": expected == actual})

    pptx_path = next(path for path in members if path.lower().endswith(".pptx"))
    slides = read_pptx(members[pptx_path])
    slide2 = next((slide["text"] for slide in slides if slide["slide"] == 2), "")
    held_title_checks = [{"title": row["topic_title_as_parsed"], "found_on_scheme_slide": normalize(row["topic_title_as_parsed"]) in normalize(slide2)} for row in held]

    extracted, all_text, extraction_errors = {}, {}, []
    for path, data in members.items():
        lower = path.lower()
        try:
            if lower.endswith(".docx"): text = read_docx(data)
            elif lower.endswith(".doc"): text = read_doc(data, path)
            elif lower.endswith(".pptx"): text = "\n\n".join(f"SLIDE {s['slide']}\n{s['text']}" for s in slides)
            else: continue
            all_text[path] = text
            if any(path.endswith(name) for name in TARGET_NAMES): extracted[path] = text
        except Exception as error:
            extraction_errors.append({"path": path, "error": str(error)})

    reconciliation_by_path = {row["archive_path"]: row for row in reconciliation}
    source_reference_checks = []
    for row in topic_inventory_rows:
        source_path = row["source_file"]
        source_record = reconciliation_by_path.get(source_path)
        source_bytes = members.get(source_path)
        source_reference_checks.append({
            "record_id": row["record_id"],
            "source_file": source_path,
            "reconciled": source_record is not None,
            "source_hash_matches": source_record is not None and source_bytes is not None and sha256(source_bytes) == source_record["sha256"],
        })
    source_reference_mismatches = [item for item in source_reference_checks if not item["reconciled"] or not item["source_hash_matches"]]

    manifest_hash_checks = []
    for line in (intake / "manifest.sha256").read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        expected_hash, relative = line.split(None, 1)
        actual_hash = sha256((intake / relative.strip()).read_bytes())
        manifest_hash_checks.append({"path": relative.strip(), "expected_sha256": expected_hash, "actual_sha256": actual_hash, "match": actual_hash == expected_hash})

    week_rows = []
    for path, text in sorted(all_text.items()):
        for line_no, line in enumerate(text.splitlines(), 1):
            for match in WEEK_RE.finditer(line):
                week_rows.append({"source_file": path, "line": line_no, "marker": match.group(0).strip(), "context": line.strip()[:260]})
    with (output / "source_week_markers.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=["source_file", "line", "marker", "context"])
        writer.writeheader(); writer.writerows(week_rows)

    def week_markers(source_path: str | None) -> list[str]:
        text = all_text.get(source_path or "", "")
        return [match.group(0).strip() for match in WEEK_RE.finditer(text)]

    corrupt_math_path = next((p for p in members if p.endswith("/ 2 MATHEMATICS.docx")), None)
    math_sibling_path = next((p for p in members if p.endswith("/JSS 2 MATHEMATICS.docx")), None)
    math_sibling_markers = week_markers(math_sibling_path)
    computer_studies_second_term_path = next((p for p in members if Path(p).name.lower() == "jss 2 computer.doc"), None)
    phe_first_term_path = next((p for p in members if Path(p).name.lower() == "phe js2.docx"), None)
    english_first_term_path = next((p for p in members if Path(p).name.lower() == "english studies.docx"), None)
    english_second_term_path = next((p for p in members if Path(p).name.lower() == "english.js 2.docx"), None)

    english_candidates = []
    for path, text in sorted(all_text.items()):
        if re.search(r"\benglish\s+(?:language|studies)\b", text, re.I) or re.search(r"\bsubject\s*[:;]\s*english\b", text, re.I):
            english_candidates.append({"source_file": path, "chars": len(text), "week_markers": [m.group(0) for m in WEEK_RE.finditer(text)]})

    (output / "computer_studies_first_term_slides.json").write_text(
        json.dumps({"source_file": pptx_path, "source_sha256": sha256(members[pptx_path]),
                    "slide_count": len(slides), "slides_with_text": sum(bool(s["text"].strip()) for s in slides),
                    "slides": slides}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    excerpts = []
    for path, text in sorted(extracted.items()):
        excerpts.append(f"\n## {path}\n"); lines = text.splitlines(); selected = set()
        for index, line in enumerate(lines):
            if WEEK_RE.search(line): selected.update(range(max(0, index - 1), min(len(lines), index + 4)))
        if not selected: excerpts.extend(lines[:100])
        else:
            last = -2
            for index in sorted(selected):
                if index > last + 1: excerpts.append("…")
                excerpts.append(f"{index + 1}: {lines[index]}"); last = index
    (output / "targeted_source_excerpts.md").write_text("\n".join(excerpts), encoding="utf-8")

    summary = {
        "archive": {"path": str(archive_path.relative_to(root)), "bytes": len(archive_bytes), "sha256": archive_hash,
                    "expected_sha256": expected_archive_hash, "hash_match": archive_hash == expected_archive_hash,
                    "member_count": len(members), "source_reconciliation_rows": len(reconciliation),
                    "source_file_hashes_match": sum(x["match"] for x in source_hash_checks),
                    "source_file_hashes_total": len(source_hash_checks),
                    "source_file_hash_mismatches": [x for x in source_hash_checks if not x["match"]]},
        "nested_zips": nested_zip_checks, "nested_member_count": len(nested_files),
        "nested_member_relations": dict(relation_counts),
        "nested_member_differences": [x for x in nested_files if x["relation"] != "identical"],
        "nested_zip_copy_checks": nested_copy_checks,
        "nested_zip_copy_mismatches": nested_copy_mismatches,
        "topic_source_reference_checks": {"rows": len(source_reference_checks), "mismatches": source_reference_mismatches},
        "intake_manifest_checks": {"files": len(manifest_hash_checks), "mismatches": [x for x in manifest_hash_checks if not x["match"]]},
        "source_anomaly_evidence": {
            "corrupt_mathematics": {"path": corrupt_math_path, "bytes": len(members[corrupt_math_path]) if corrupt_math_path else None,
                                    "sha256": sha256(members[corrupt_math_path]) if corrupt_math_path else None,
                                    "extraction_error": next((x["error"] for x in extraction_errors if x["path"] == corrupt_math_path), None)},
            "mathematics_sibling": {"path": math_sibling_path, "text_chars": len(all_text.get(math_sibling_path or "", "")),
                                    "week_markers": math_sibling_markers},
            "english_first_term": {"path": english_first_term_path, "week_markers": week_markers(english_first_term_path)},
            "english_second_term": {"path": english_second_term_path, "week_markers": week_markers(english_second_term_path)},
            "computer_studies_second_term": {"path": computer_studies_second_term_path, "week_markers": week_markers(computer_studies_second_term_path)},
            "phe_first_term": {"path": phe_first_term_path, "week_markers": week_markers(phe_first_term_path)},
        },
        "legacy_inventory": {"subjects": len(subject_counts), "subject_names": sorted(subject_counts),
                             "term_rows": dict(term_counts), "total_import_ready_rows": len(inventory),
                             "subject_totals": dict(subject_counts), "coverage_checks_pass": all(x["match"] for x in coverage_checks),
                             "coverage_mismatches": [x for x in coverage_checks if not x["match"]],
                             "rows_by_subject_term": {f"{s}|{t}": n for (s, t), n in sorted(row_counts.items())}},
        "held_computer_studies": {"rows": len(held), "pptx_path": pptx_path, "pptx_sha256": sha256(members[pptx_path]),
                                  "slide_count": len(slides), "slides_with_text": sum(bool(s["text"].strip()) for s in slides),
                                  "scheme_slide_text": slide2, "held_titles_found_on_scheme_slide": sum(x["found_on_scheme_slide"] for x in held_title_checks),
                                  "held_title_checks": held_title_checks,
                                  "lesson_slides_with_text": sum(bool(s["text"].strip()) for s in slides if s["slide"] >= 3)},
        "english_source_search": {"candidate_count": len(english_candidates), "candidates": english_candidates},
        "week_marker_rows": len(week_rows), "extraction_errors": extraction_errors,
        "source_hash_checks": source_hash_checks, "coverage_checks": coverage_checks,
    }
    (output / "forensics_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"archive_hash_match": summary["archive"]["hash_match"],
                      "source_hashes": f'{summary["archive"]["source_file_hashes_match"]}/{summary["archive"]["source_file_hashes_total"]}',
                      "subjects": summary["legacy_inventory"]["subjects"], "import_rows": summary["legacy_inventory"]["total_import_ready_rows"],
                      "held_rows": summary["held_computer_studies"]["rows"], "pptx_slides": summary["held_computer_studies"]["slide_count"],
                      "pptx_text_slides": summary["held_computer_studies"]["slides_with_text"],
                      "nested_member_relations": summary["nested_member_relations"],
                      "nested_copy_mismatches": len(summary["nested_zip_copy_mismatches"]),
                      "topic_source_reference_mismatches": len(summary["topic_source_reference_checks"]["mismatches"]),
                      "english_source_candidates": summary["english_source_search"]["candidate_count"],
                      "extraction_errors": len(extraction_errors)}, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
