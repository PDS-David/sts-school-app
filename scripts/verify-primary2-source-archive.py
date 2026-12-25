#!/usr/bin/env python3
"""Verify the Primary 2 source archive against the committed member hash register."""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_ARCHIVE_SHA256 = "cbb5aacb7b4477d2b2eb126ade0a2639f1ad26a92a935bd4658322a56e848b9f"
EXPECTED_GAPS = {
    ("Agricultural Science", "1st Term"),
    ("Agricultural Science", "2nd Term"),
    ("Basic Technology", "2nd Term"),
    ("Home Economics", "3rd Term"),
}


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", type=Path, default=ROOT / "docs/curriculum/source-archives/primary/BASIC_TWO-20260507T065903Z-3-001.zip")
    parser.add_argument("--hash-register", type=Path, default=ROOT / "docs/curriculum/primary1-6/PRIMARY1_6_SOURCE_HASHES.csv")
    parser.add_argument("--reconciliation", type=Path, default=ROOT / "docs/curriculum/primary2/P2_LEGACY_SOURCE_RECONCILIATION_20261225.csv")
    parser.add_argument("--gaps", type=Path, default=ROOT / "docs/curriculum/primary2/P2_LEGACY_SOURCE_GAPS_20261225.csv")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()

    archive_bytes = args.archive.read_bytes()
    archive_hash = sha256(archive_bytes)
    if archive_hash != EXPECTED_ARCHIVE_SHA256:
        raise SystemExit(f"Primary 2 archive SHA-256 mismatch: {archive_hash}")

    register = [row for row in read_csv(args.hash_register) if row["class"] == "Primary 2"]
    if len(register) != 49:
        raise SystemExit(f"Expected 49 P2 member-hash records; found {len(register)}")
    if len({row["member"] for row in register}) != len(register):
        raise SystemExit("Duplicate member path in Primary 2 hash register")

    nested_reports = []
    unregistered_nested_documents = []
    unreviewed_nested_members = []
    expected_nested_archives = {
        "BASIC TWO/1st Term Basic 2-20230730T160405Z-001.zip",
        "BASIC TWO/2nd Term Basic 2-20230730T160431Z-001.zip",
        "BASIC TWO/3rd Term Basic 2-20230730T160500Z-001.zip",
    }
    with zipfile.ZipFile(args.archive) as zf:
        infos = zf.infolist()
        files = {info.filename: info for info in infos if not info.is_dir()}
        word_documents = {
            name: info for name, info in files.items()
            if Path(name).suffix.lower() in {".doc", ".docx"}
        }
        nested_archives = {
            name: info for name, info in files.items()
            if Path(name).suffix.lower() == ".zip"
        }
        other_members = sorted(
            name for name in files
            if Path(name).suffix.lower() not in {".doc", ".docx", ".zip"}
        )
        if len(infos) != 52 or len(word_documents) != 49 or len(nested_archives) != 3:
            raise SystemExit(
                f"Expected 52 outer entries = 49 Word documents + 3 nested term archives; "
                f"found {len(infos)} / {len(word_documents)} / {len(nested_archives)}"
            )
        if set(nested_archives) != expected_nested_archives:
            raise SystemExit(
                "Nested term archive names differ from the reviewed inventory: "
                + repr(sorted(nested_archives))
            )
        if other_members:
            raise SystemExit("Unexpected non-document outer archive members: " + repr(other_members))

        expected_paths = {row["member"] for row in register}
        if set(word_documents) != expected_paths:
            missing = sorted(expected_paths - set(word_documents))
            unregistered = sorted(set(word_documents) - expected_paths)
            raise SystemExit(f"Archive/register Word-document mismatch; missing={missing}; unregistered={unregistered}")

        registered_hashes = {row["sha256"] for row in register}
        for row in register:
            info = word_documents[row["member"]]
            data = zf.read(info)
            actual_hash = sha256(data)
            if len(data) != int(row["bytes"]) or actual_hash != row["sha256"]:
                raise SystemExit(
                    f"Member mismatch: {row['member']} bytes={len(data)} sha256={actual_hash}; "
                    f"expected bytes={row['bytes']} sha256={row['sha256']}"
                )

        for name, info in sorted(nested_archives.items()):
            nested_bytes = zf.read(info)
            nested_report = {
                "name": name,
                "bytes": len(nested_bytes),
                "sha256": sha256(nested_bytes),
                "zip_integrity": "PASS",
                "entries": 0,
                "word_documents": 0,
                "matched_outer_document_hashes": 0,
                "unique_unregistered_word_documents": [],
                "other_members": [],
            }
            with zipfile.ZipFile(io.BytesIO(nested_bytes)) as nested:
                bad_member = nested.testzip()
                if bad_member:
                    raise SystemExit(f"Corrupt nested archive {name}; first bad member: {bad_member}")
                nested_infos = [item for item in nested.infolist() if not item.is_dir()]
                nested_report["entries"] = len(nested_infos)
                for item in nested_infos:
                    suffix = Path(item.filename).suffix.lower()
                    if suffix in {".doc", ".docx"}:
                        nested_report["word_documents"] += 1
                        digest = sha256(nested.read(item))
                        if digest in registered_hashes:
                            nested_report["matched_outer_document_hashes"] += 1
                        else:
                            unique = {
                                "member": item.filename,
                                "bytes": item.file_size,
                                "sha256": digest,
                            }
                            nested_report["unique_unregistered_word_documents"].append(unique)
                            unregistered_nested_documents.append({"archive": name, **unique})
                    else:
                        other = {
                            "member": item.filename,
                            "bytes": item.file_size,
                            "suffix": suffix,
                        }
                        nested_report["other_members"].append(other)
                        unreviewed_nested_members.append({"archive": name, **other})
            nested_reports.append(nested_report)

    reconciliation = read_csv(args.reconciliation)
    if len(reconciliation) != 49:
        raise SystemExit(f"Expected 49 P2 reconciliation rows; found {len(reconciliation)}")
    if {row["archive_member"] for row in reconciliation} != {row["member"] for row in register}:
        raise SystemExit("P2 reconciliation member set differs from the source hash register")

    dispositions = {}
    for row in reconciliation:
        dispositions[row["source_disposition"]] = dispositions.get(row["source_disposition"], 0) + 1
    expected_dispositions = {
        "LIVE_CANONICAL_SOURCE": 30,
        "DUPLICATE_IDENTICAL_ARCHIVE_MEMBER": 17,
        "EXCLUDED_SOURCE": 2,
    }
    if dispositions != expected_dispositions:
        raise SystemExit(f"P2 source dispositions changed: {dispositions}")
    if sum(int(row["live_topic_count"]) for row in reconciliation) != 261:
        raise SystemExit("P2 live topic count no longer reconciles to 261")
    if any(row["source_disposition"] == "NOT_IN_LIVE_CROSSWALK" for row in reconciliation):
        raise SystemExit("A retained P2 source file is not represented in the live crosswalk")

    gaps = read_csv(args.gaps)
    actual_gaps = {(row["subject"], row["term"]) for row in gaps}
    if actual_gaps != EXPECTED_GAPS:
        raise SystemExit(f"P2 source-gap register changed unexpectedly: {sorted(actual_gaps)}")

    report = {
        "status": "PASS",
        "archive_sha256": archive_hash,
        "zip_entries": 52,
        "document_members": 49,
        "nested_term_archives": 3,
        "member_hashes_verified": 49,
        "nested_archive_reports": nested_reports,
        "unregistered_nested_word_documents": unregistered_nested_documents,
        "unreviewed_nested_members": unreviewed_nested_members,
        "source_dispositions": dispositions,
        "live_topic_rows_reconciled": 261,
        "unresolved_source_cells": [
            {"subject": subject, "term": term} for subject, term in sorted(actual_gaps)
        ],
        "production_writes": False,
    }
    rendered = json.dumps(report, indent=2) + "\n"
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(rendered, encoding="utf-8")
    print(rendered, end="")
    if unregistered_nested_documents or unreviewed_nested_members:
        raise SystemExit(
            "Nested archive contents need source-register review: "
            f"{len(unregistered_nested_documents)} unique Word documents and "
            f"{len(unreviewed_nested_members)} other members."
        )


if __name__ == "__main__":
    main()
