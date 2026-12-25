#!/usr/bin/env python3
"""Read-only verification of the owner-supplied Primary 6 source archive."""
import argparse
import csv
import hashlib
import io
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "docs/curriculum/source-archives/primary/BASIC_SIX-20260507T065850Z-3-001.zip"
REGISTER = ROOT / "docs/curriculum/primary1-6/PRIMARY1_6_SOURCE_HASHES.csv"
EXPECTED_ARCHIVE_SHA256 = "59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466"
EXPECTED_MEMBERS = 56
EXPECTED_REGISTERED_DOCUMENTS = 53
EXPECTED_NESTED_ARCHIVES = 3


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    payload = ARCHIVE.read_bytes()
    archive_hash = sha256(payload)
    if archive_hash != EXPECTED_ARCHIVE_SHA256:
        raise SystemExit(f"Primary 6 archive SHA-256 mismatch: {archive_hash}")

    expected = {}
    with REGISTER.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            if row["class"] == "Primary 6":
                member = row["member"]
                digest = row["sha256"]
                if member in expected and expected[member] != digest:
                    raise SystemExit(f"Conflicting registered hashes for {member}")
                expected[member] = digest

    if len(expected) != EXPECTED_REGISTERED_DOCUMENTS:
        raise SystemExit(f"Expected {EXPECTED_REGISTERED_DOCUMENTS} unique registered members; found {len(expected)}")

    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        bad = archive.testzip()
        if bad:
            raise SystemExit(f"Outer ZIP CRC failure: {bad}")
        members = [name for name in archive.namelist() if not name.endswith("/")]
        documents = [name for name in members if name.lower().endswith((".doc", ".docx"))]
        nested = [name for name in members if name.lower().endswith(".zip")]
        if len(members) != EXPECTED_MEMBERS or len(documents) != EXPECTED_REGISTERED_DOCUMENTS or len(nested) != EXPECTED_NESTED_ARCHIVES:
            raise SystemExit(f"Unexpected archive shape: members={len(members)} Word docs={len(documents)} nested ZIPs={len(nested)}")

        actual = {}
        for member in documents:
            digest = sha256(archive.read(member))
            actual[member] = digest
            if member not in expected:
                raise SystemExit(f"Unregistered Primary 6 source document: {member} ({digest})")
            if digest != expected[member]:
                raise SystemExit(f"Source hash mismatch: {member}")
        missing = sorted(set(expected) - set(actual))
        if missing:
            raise SystemExit("Registered source members missing from archive: " + ", ".join(missing))

        nested_reports = []
        for member in nested:
            with zipfile.ZipFile(io.BytesIO(archive.read(member))) as inner:
                bad_inner = inner.testzip()
                if bad_inner:
                    raise SystemExit(f"Nested ZIP CRC failure: {member}:{bad_inner}")
                nested_reports.append({
                    "member": member,
                    "entries": len([name for name in inner.namelist() if not name.endswith("/")]),
                    "wordDocuments": len([name for name in inner.namelist() if name.lower().endswith((".doc", ".docx"))]),
                    "zipIntegrity": "PASS",
                })

    report = {
        "archive": ARCHIVE.name,
        "sha256": archive_hash,
        "bytes": len(payload),
        "members": len(members),
        "registeredWordDocuments": len(actual),
        "registeredSourceEntries": len(expected),
        "uniqueDocumentHashes": len(set(actual.values())),
        "nestedTermArchives": nested_reports,
        "outerZipIntegrity": "PASS",
        "allRegisteredMemberHashes": "PASS",
        "productionWrites": False,
    }
    rendered = json.dumps(report, indent=2) + "\n"
    print(rendered, end="")
    if args.report:
        args.report.write_text(rendered, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
