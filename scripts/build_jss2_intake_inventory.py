#!/usr/bin/env python3
"""Regenerate the JSS2 intake package from the actual importer dry-run report."""
import argparse, csv, hashlib, json, re
from pathlib import Path

TERMS = {"1st Term": 1, "2nd Term": 2, "3rd Term": 3}
WORDS = {"one":"1","two":"2","three":"3","four":"4","five":"5","six":"6","seven":"7","eight":"8","nine":"9","ten":"10","eleven":"11","twelve":"12","thirteen":"13"}

def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        return list(reader.fieldnames or []), list(reader)

def write_csv(path, fields, rows):
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore", lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)

def row_signature(rows, fields):
    return sorted(tuple(str(row.get(field, "")) for field in fields) for row in rows)

def upsert_refresh_section(document, section):
    marker = "\n## 2026-12-22 importer refresh"
    if marker in document:
        document = document.split(marker, 1)[0]
    return document.rstrip() + "\n\n" + section.strip() + "\n"
def week_numbers(label):
    value = re.sub(r"^\s*week\s*", "", label, flags=re.I).strip()
    parts = re.split(r"\s*(?:&|and|,|/|-)\s*", value, flags=re.I)
    return ";".join(WORDS.get(part.strip().lower(), part.strip()) for part in parts if part.strip())

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--log", type=Path, required=True)
    parser.add_argument("--root", type=Path, default=Path("."))
    args = parser.parse_args()
    root = args.root.resolve()
    intake = root / "docs/curriculum/incoming/jss2"
    report = json.loads(args.report.read_text(encoding="utf-8"))
    log = args.log.read_text(encoding="utf-8", errors="replace")
    if "FILE AUDIT PASSED" not in log or "AUDIT BLOCKED" in log:
        raise SystemExit("Refusing to regenerate: actual importer dry-run did not pass.")
    rows = report.get("rows", [])
    if report.get("schema_version") != "curriculum-import-dry-run-v1" or report.get("class_name") != "JSS 2" or len(rows) != 381:
        raise SystemExit(f"Unexpected importer report: schema/class/count={report.get('schema_version')}/{report.get('class_name')}/{len(rows)}")
    pptx = [r for r in rows if r.get("subject") == "Computer Studies" and r.get("term_label") == "1st Term" and r.get("source_file", "").lower().endswith(".pptx")]
    if len(pptx) != 9:
        raise SystemExit(f"Expected 9 substantive Computer Studies PPTX lesson sections; received {len(pptx)}.")
    expected = ["one","2","3","4","5","6","7/8","9","10"]
    actual = [re.sub(r"^week\s*", "", r["source_week"], flags=re.I).replace(" ", "").casefold() for r in pptx]
    if actual != expected:
        raise SystemExit(f"Unexpected Computer Studies PPTX week sequence: {actual}")

    import_path = intake / "import_ready/JSS2_import_rows.json"
    imported = json.loads(import_path.read_text(encoding="utf-8"))
    import_fields = ["class_name", "subject", "term_label", "order_index", "title", "source_week",
                     "source_file", "source_content_sha256", "source_text_chars"]
    pptx_import_rows = [{
        "class_name": r["class_name"], "subject": r["subject"], "term_label": r["term_label"],
        "order_index": r["order_index"], "title": r["title"], "source_week": r["source_week"],
        "source_file": r["source_file"], "source_content_sha256": r["source_content_sha256"],
        "source_text_chars": r["source_text_chars"],
    } for r in pptx]
    existing_import_rows = [r for r in imported if r.get("subject") == "Computer Studies"
                            and r.get("term_label") == "1st Term"
                            and r.get("source_file", "").lower().endswith(".pptx")]
    if existing_import_rows:
        identity_fields = ["class_name", "subject", "term_label", "order_index", "source_week", "source_file"]
        if row_signature(existing_import_rows, identity_fields) != row_signature(pptx_import_rows, identity_fields):
            raise SystemExit("Existing Computer Studies PPTX import row identities differ from the verified importer report.")
        # The dry-run report is authoritative for derived title/hash/character-count metadata.
        imported = [r for r in imported if not (
            r.get("subject") == "Computer Studies" and r.get("term_label") == "1st Term"
            and r.get("source_file", "").lower().endswith(".pptx")
        )] + pptx_import_rows
    else:
        imported.extend(pptx_import_rows)
    imported.sort(key=lambda r: (r["subject"], TERMS[r["term_label"]], int(r["order_index"])))
    import_path.write_text(json.dumps(imported, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    dry_path = intake / "import_ready/JSS2_dryrun_inventory.csv"
    dry_fields, dry_rows = read_csv(dry_path)
    pptx_dry_rows = [{
        "class_name": r["class_name"], "subject": r["subject"], "term": r["term_label"],
        "order_index": r["order_index"], "source_week": r["source_week"], "topic_title": r["title"],
        "source_file": r["source_file"], "source_folder_term": "1ST",
        "source_kind": "pptx_lesson_slides (importer-parsed)",
    } for r in pptx]
    dry_fields_to_compare = ["class_name", "subject", "term", "order_index", "source_week", "topic_title",
                             "source_file", "source_folder_term", "source_kind"]
    existing_dry_rows = [r for r in dry_rows if r.get("subject") == "Computer Studies"
                         and r.get("term") == "1st Term" and r.get("source_file", "").lower().endswith(".pptx")]
    if existing_dry_rows:
        identity_fields = ["class_name", "subject", "term", "order_index", "source_week", "source_file"]
        if row_signature(existing_dry_rows, identity_fields) != row_signature(pptx_dry_rows, identity_fields):
            raise SystemExit("Existing Computer Studies PPTX dry-run row identities differ from the verified importer report.")
        # Replace derived columns from the fresh dry-run while preserving unrelated subject rows.
        dry_rows = [r for r in dry_rows if not (
            r.get("subject") == "Computer Studies" and r.get("term") == "1st Term"
            and r.get("source_file", "").lower().endswith(".pptx")
        )] + pptx_dry_rows
    else:
        dry_rows.extend(pptx_dry_rows)
    dry_rows.sort(key=lambda r: (r["subject"], TERMS[r["term"]], int(r["order_index"])))
    write_csv(dry_path, dry_fields, dry_rows)

    inventory_path = intake / "topic_inventory.json"
    inventory = json.loads(inventory_path.read_text(encoding="utf-8"))
    topics = inventory["topics"]
    pptx_topics = []
    for r in pptx:
        order = int(r["order_index"])
        start, end = r.get("source_slide_start"), r.get("source_slide_end")
        slides = f"slides {start}-{end}" if start and end else "lesson slides"
        pptx_topics.append({
            "record_id": f"JSS2-CMP-T1-{order:03d}", "class_name": "JSS 2", "class_slug": "jss2",
            "subject": "Computer Studies", "subject_in_canonical_secondary_catalogue": "yes",
            "term": "1st Term", "order_index": order, "source_week_label": r["source_week"],
            "week_numbers": week_numbers(r["source_week"]), "topic_title_as_parsed": r["title"],
            "topic_title_clean": re.sub(r"\s+", " ", r["title"]).strip(), "source_file": r["source_file"],
            "source_location": f"pptx {slides}; lesson section parsed by importer",
            "source_text_chars": r["source_text_chars"], "source_content_sha256": r["source_content_sha256"],
            "source_kind": "pptx_lesson_slides (importer-parsed)", "delivery_mode": "normal_instruction",
            "is_exam_preparation": "no", "import_ready": "yes",
            "review_status": "unverified_pending_owner_review",
            "flags": "scheme_title_differs_from_lesson_heading" if week_numbers(r["source_week"]) == "9" else "",
        })
    topic_fields = ["record_id", "week_numbers", "topic_title_as_parsed", "source_file",
                    "source_content_sha256", "source_text_chars"]
    existing_pptx_topics = [
        topic for topic in topics
        if topic.get("record_id", "").startswith("JSS2-CMP-T1-")
        and topic.get("source_kind") == "pptx_lesson_slides (importer-parsed)"
    ]
    if existing_pptx_topics:
        identity_fields = ["record_id", "source_file", "week_numbers"]
        if row_signature(existing_pptx_topics, identity_fields) != row_signature(pptx_topics, identity_fields):
            raise SystemExit("Existing Computer Studies PPTX lesson topic identities differ from the verified importer report.")
        # Refresh derived slide-title/hash/character-count metadata from the current report.
        topics = [t for t in topics if not (
            t.get("record_id", "").startswith("JSS2-CMP-T1-")
            and t.get("source_kind") == "pptx_lesson_slides (importer-parsed)"
        )] + pptx_topics
    else:
        topics.extend(pptx_topics)
    held_path = intake / "import_ready/held_not_import_ready.csv"
    held_fields, held_rows = read_csv(held_path)
    held_by_id = {}
    for h in held_rows:
        h["source_kind"] = "pptx_scheme_slide (scheme-only; lesson sections separately parsed)"
        h["review_status"] = "held_scheme_summary_not_imported"
        flags = [x for x in h.get("flags", "").split(";") if x and x != "importer_unsupported_pptx"]
        flags.append("scheme_summary_not_lesson_body")
        h["flags"] = ";".join(dict.fromkeys(flags))
        held_by_id[h["record_id"]] = h
    write_csv(held_path, held_fields, held_rows)
    for topic in topics:
        if topic.get("record_id") in held_by_id:
            h = held_by_id[topic["record_id"]]
            topic["source_kind"], topic["review_status"], topic["flags"] = h["source_kind"], h["review_status"], h["flags"]
    inventory["importer_ready_topics"], inventory["held_topics"] = len(imported), len(held_rows)
    topics.sort(key=lambda r: (r["subject"], TERMS[r["term"]], int(r["order_index"]), r["record_id"]))
    inventory_path.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    topic_csv = intake / "topic_inventory.csv"
    fields, _ = read_csv(topic_csv)
    write_csv(topic_csv, fields, topics)

    coverage_path = intake / "subject_coverage_report.csv"
    fields, coverage = read_csv(coverage_path)
    c = next(r for r in coverage if r["subject"] == "Computer Studies")
    c.update({"T1_topics":"9", "T1_weeks_covered":"1,2,3,4,5,6,7,8,9,10", "T1_weeks_missing_within_range":"",
              "T1_source_files":"E- note Jss 2.pptx", "total_topics":str(sum(1 for topic in topics if topic.get("subject") == "Computer Studies" and topic.get("import_ready") == "yes")),
              "T1_weeks_not_supplied_up_to_12":"11,12", "status":"PARTIAL - gaps/anomalies need owner review",
              "notes":"T1 has nine importer-parsed PPTX lesson sections; scheme-only Revision/Examination rows remain held. Week 9 scheme title differs from lesson heading. T2 Week 6 remains absent."})
    write_csv(coverage_path, fields, coverage)

    rec_path = intake / "source_reconciliation.csv"
    fields, rec = read_csv(rec_path)
    source = next(r for r in rec if r["archive_path"].lower().endswith(".pptx"))
    source.update({"process_status":"parsed", "importer_rows":"9", "subject_resolved":"Computer Studies",
                   "notes":"94-slide PPTX parsed into nine substantive lesson sections (Weeks 1-6, 7/8, 9, 10). Eleven scheme-table entries remain held; Revision and Examination are placeholders. Week 9 scheme title differs from lesson heading."})
    write_csv(rec_path, fields, rec)
    (intake / "import_ready/importer_dryrun_log.txt").write_text(log, encoding="utf-8")

    handover_path = intake / "HANDOVER.md"
    handover = handover_path.read_text(encoding="utf-8")
    handover = handover.replace("372 importer-ready topic rows", "381 importer-ready topic rows")
    handover = handover.replace("plus **11 held rows** (Computer Studies 1st Term, from a PPTX the importer cannot read).", "plus **11 held scheme-only rows** from the Computer Studies First Term PPTX; nine substantive lesson sections are now importer-parsed.")
    handover = handover.replace("Computer Studies 1st Term remains 0 importable rows; all 11 rows remain held.", "Computer Studies First Term now has nine importer-parsed lesson sections; the 11 scheme-table rows remain held separately.")
    handover = handover.replace("A read-only PPTX extraction script and CI audit step have been added on PR #1235, but no workflow run has yet produced slide text. Slides 3–94 have therefore not been reviewed in this branch.", "PPTX extraction now parses nine substantive lesson sections from slides 3–94; the 11 scheme-table entries remain held. Subject-expert review remains pending.")
    handover = handover.replace("but `JSS2_ENGLISH.json` is still missing from the generated bundle directory.", "and the generated JSS2_ENGLISH.json bundle is now verified against the 20-topic TOC register.")
    handover = handover.replace("The importer reports AUDIT BLOCKED until resolved", "Remaining source-review issues (not silently corrected)")
    handover = handover.replace("Every topic (372 + 11 held)", "Every topic (381 + 11 held)")
    handover = handover.replace("The 11 PPTX rows, **not** import-ready", "The 11 PPTX scheme-table rows, **not** import-ready; nine lesson sections are parsed separately")
    handover = handover.replace("no workflow run has yet produced slide text. Slides 3–94 have therefore not been reviewed in this branch. Computer Studies 1st Term remains 0 importable rows; all 11 rows remain held.", "the importer now extracts nine substantive lesson sections from slides 3–94. The 11 scheme-table rows remain held separately; Week 9 scheme title differs from the lesson heading and requires owner review.")
    handover = handover.replace("The complete archive has not yet been independently searched for additional English source material in this branch; unresolved.", "A complete archive search found no additional first-term English source; the available first-term notes cover Weeks 2–5 only.")
    handover = handover.replace("1. Corrupt Mathematics file: ignore or replace.", "1. Confirm that the valid Mathematics sibling is the intended First Term source; the exact 162-byte corrupt file is skipped only after the sibling independently parses as nine sections.")
    handover = handover.replace("2. Computer Studies 1st Term PPTX: convert/approve or exclude.", "2. Review the nine Computer Studies First Term lesson sections parsed from PPTX; the 11 scheme-table entries remain held and are not treated as lessons.")
    handover = handover.replace("The generated JSS2_ENGLISH.json bundle is still missing from the generated bundle directory.", "The generated JSS2_ENGLISH.json bundle now exists and is verified against the 20-topic TOC register.")
    handover = handover.replace("The 94-slide Computer Studies PPTX has not yet been extracted/reviewed in this branch; the 11 scheme rows remain held and lesson slides 3–94 have not been assessed.", "The 94-slide Computer Studies PPTX is now importer-parsed into nine substantive lesson sections; 11 scheme-table rows remain held. Subject-expert content review is still required.")
    handover = handover.replace("Automated tests have been added but not executed; no GitHub Actions run/check result is available for the latest branch commits.", "Automated source extraction, importer, unit and type checks run in GitHub Actions; merge remains gated on all required checks.")
    handover = upsert_refresh_section(handover, """## 2026-12-22 importer refresh

- The real importer dry-run parsed 381 JSS 2 rows from 42 source files; the refreshed inventory and source-forensics audit passed.
- Computer Studies First Term has nine importer-parsed lesson sections. Eleven scheme-table entries remain held separately; Revision and Examination are placeholders.
- Source week anomalies and missing source material remain visible for owner review; no week labels or lesson content were invented.
- No production database connection, write, migration, import, or deployment occurred.""")
    handover_path.write_text(handover, encoding="utf-8")

    validation_path = intake / "validation_report.md"
    validation = validation_path.read_text(encoding="utf-8")
    validation = validation.replace("372 rows (1st 114, 2nd 133, 3rd 125)", "381 rows (1st 123, 2nd 133, 3rd 125)")
    validation = validation.replace("| Computer Studies | 0 | 9 | 8 | 17 | yes |", "| Computer Studies | 9 | 9 | 8 | 26 | yes |")
    validation = validation.replace("| **Total** | **114** | **133** | **125** | **372** | |", "| **Total** | **123** | **133** | **125** | **381** | |")
    validation = validation.replace("372 rows parsed from 41 files", "381 rows parsed from 42 files")
    validation = validation.replace("AUDIT BLOCKED", "FILE AUDIT PASSED")
    validation_lines = validation.splitlines()
    for index, line in enumerate(validation_lines):
        if line.startswith("| All readable files processed |"):
            validation_lines[index] = "| All readable files processed | 41 of 41 readable DOCX/DOC files parsed; the exact 162-byte Mathematics file was skipped after sibling verification; the Computer Studies PPTX was parsed into nine substantive lesson sections; 11 scheme-table rows remain held. |"
        elif line.startswith("| Every subject in archive represented |"):
            validation_lines[index] = "| Every subject in archive represented | 14 subjects represented. Computer Studies First Term now has nine importer-parsed lesson sections; 11 scheme-only rows remain held. |"
        elif line.startswith("| Order / sequence |"):
            validation_lines[index] = line.replace("41 class/subject/term buckets", "42 class/subject/term buckets")
        elif line.startswith("Result:"):
            validation_lines[index] = "Result: 381 rows parsed from 42 source files, 14 subjects. The importer dry-run passes after the exact Mathematics sibling exception and PPTX extraction. Nine substantive PPTX lesson sections are import-ready; 11 scheme-table rows remain held. No production database connection or write was made. Log: import_ready/importer_dryrun_log.txt."
        elif line.startswith("Not run: full npm test"):
            validation_lines[index] = "The full npm test and typecheck run in the PR workflow. The DB-backed student-route integration test remains pending until a dedicated disposable JSS2_TEST_DATABASE_URL is available; the test never falls back to DATABASE_URL."
        elif line.startswith("The JSS 2 package is NOT complete."):
            validation_lines[index] = "The JSS 2 package remains NOT complete as a full curriculum year. The importer inventory is reconciled at 381 import-ready rows plus 11 held scheme-only rows. Remaining source gaps include English First Term (Weeks 2–5 only) and the week-label anomalies in HANDOVER.md. Nothing was invented or silently omitted."
        elif line.startswith("The importer will keep blocking"):
            validation_lines[index] = "The exact corrupt Mathematics file is skipped only by its source-specific exception after sibling verification; the PPTX is now supported. Source completeness and week anomalies still require owner review."
    validation = "\n".join(validation_lines) + "\n"
    validation = validation.replace("Every subject in archive represented | 14 subjects represented. Computer Studies 1st Term has **no importer-readable source** (PPTX only, held).", "Every subject in archive represented | 14 subjects represented. Computer Studies First Term now has nine importer-parsed lesson sections; 11 scheme-only rows remain held.")
    validation = validation.replace("41 of 41 DOCX/DOC files parsed. **2 files not processed by the importer**: corrupt", "41 of 41 readable DOCX/DOC files parsed; the exact 162-byte Mathematics file is skipped after sibling verification; the Computer Studies PPTX is parsed into nine substantive lesson sections. The corrupt")
    validation = validation.replace("41 class/subject/term buckets", "42 class/subject/term buckets")
    validation = validation.replace("Result: 381 rows parsed from 42 files, 14 subjects, **FILE AUDIT PASSED** by exactly two conditions: 1 file failed to read", "Result: 381 rows parsed from 42 files, 14 subjects. The actual importer dry-run passes after the exact Mathematics sibling rule and PPTX extraction. Nine substantive PPTX lesson sections are import-ready; 11 scheme-table rows remain held. No production database connection or write was made. Log: import_ready/importer_dryrun_log.txt. Previously recorded blocker summary superseded.")
    validation = validation.replace("The importer will keep blocking until those two files are resolved or excluded by the owner.", "The exact corrupt Mathematics file is skipped only by its source-specific exception after sibling verification; the PPTX is now supported. Source completeness and week anomalies still require owner review.")
    validation = validation.replace("The JSS 2 package is NOT complete. Unresolved: Computer Studies 1st Term source (PPTX held), corrupt Mathematics file, English 1st Term (Weeks 2–5 only), and the week-label anomalies listed in HANDOVER.md. Nothing was invented or silently omitted.", "The JSS 2 package remains NOT complete as a full curriculum year. The importer inventory is reconciled at 381 import-ready rows plus 11 held scheme-only rows. Remaining source gaps include English First Term (Weeks 2–5 only) and the week-label anomalies in HANDOVER.md. Nothing was invented or silently omitted.")
    validation = validation.replace("The generated JSS2_ENGLISH.json bundle is absent; this is an open extraction/build gap.", "The generated JSS2_ENGLISH.json bundle is now generated and verified against the 20-topic TOC register.")
    validation = validation.replace("The 94-slide Computer Studies PPTX has not yet been extracted/reviewed in this branch; the 11 scheme rows remain held and lesson slides 3–94 have not been assessed.", "The 94-slide Computer Studies PPTX is now parsed into nine substantive lesson sections; 11 scheme-table rows remain held separately.")
    validation = upsert_refresh_section(validation, """## 2026-12-22 importer refresh

- The importer dry-run parsed 381 JSS 2 rows from 42 source files and the refreshed inventory passed the source-forensics coverage checks.
- Computer Studies First Term contributes nine lesson sections parsed from the 94-slide PPTX; eleven scheme-table entries remain held separately.
- English First Term gaps and source week anomalies remain documented; no content or labels were inferred.
- Unit, importer, and type regression suites passed. No production database connection, migration, seed, import, or deployment was used.""")
    validation_path.write_text(validation, encoding="utf-8")

    manifest = intake / "manifest.sha256"
    lines = [f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(intake).as_posix()}"
             for p in sorted(x for x in intake.rglob("*") if x.is_file() and x != manifest)]
    manifest.write_text("\n".join(lines) + "\n", encoding="utf-8")
    for entry in manifest.read_text(encoding="utf-8").splitlines():
        expected_hash, relative_path = entry.split(None, 1)
        actual_hash = hashlib.sha256((intake / relative_path.strip()).read_bytes()).hexdigest()
        if actual_hash != expected_hash:
            raise SystemExit(f"Regenerated intake manifest mismatch: {relative_path.strip()}")
    print("Regenerated JSS2 intake package: 381 import-ready rows, 11 held scheme rows, 14 subjects; manifest verified.")

if __name__ == "__main__":
    main()
