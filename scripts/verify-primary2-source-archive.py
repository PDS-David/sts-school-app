#!/usr/bin/env python3
"""Verify the Primary 2 source archive against the committed member hash register."""
from __future__ import annotations

import argparse
import csv
import hashlib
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

    with zipfile.ZipFile(args.archive) as zf:
        infos = zf.infolist()
        files = {info.filename: info for info in infos if not info.is_dir()}
        if len(infos) != 52 or len(files) != 49:
            raise SystemExit(f"Expected 52 ZIP entries / 49 documents; found {len(infos)} / {len(files)}")
        expected_paths = {row["member"] for row in register}
        if set(files) != expected_paths:
            missing = sorted(expected_paths - set(files))
            unregistered = sorted(set(files) - expected_paths)
            raise SystemExit(f"Archive/register membership mismatch; missing={missing}; unregistered={unregistered}")

        for row in register:
            info = files[row["member"]]
            data = zf.read(info)
            actual_hash = sha256(data)
            if len(data) != int(row["bytes"]) or actual_hash != row["sha256"]:
                raise SystemExit(
                    f"Member mismatch: {row['member']} bytes={len(data)} sha256={actual_hash}; "
                    f"expected bytes={row['bytes']} sha256={row['sha256']}"
                )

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
        "member_hashes_verified": 49,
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


if __name__ == "__main__":
    main()
