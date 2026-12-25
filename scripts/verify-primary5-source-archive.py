#!/usr/bin/env python3
"""Read-only verification of the owner-supplied Primary 5 source archive."""
import argparse
import csv
import hashlib
import io
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "docs/curriculum/source-archives/primary/BASIC_FIVE-20260506T172525Z-3-001.zip"
REGISTER = ROOT / "docs/curriculum/primary1-6/PRIMARY1_6_SOURCE_HASHES.csv"
EXPECTED_ARCHIVE_SHA256 = "1cb76583aaa8ecf145e1cd394a3c72be06c34432f625b45c61f6d3af4fe8e4b4"
EXPECTED_MEMBERS = 46
EXPECTED_DOCUMENTS = 43
EXPECTED_NESTED = 3


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    archive_bytes = ARCHIVE.read_bytes()
    archive_hash = sha256(archive_bytes)
    if archive_hash != EXPECTED_ARCHIVE_SHA256:
        raise SystemExit(f"Primary 5 archive SHA-256 mismatch: {archive_hash}")
    expected = {}
    with REGISTER.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            if row["class"] == "Primary 5":
                expected[row["member"]] = row["sha256"]
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        bad = archive.testzip()
        if bad:
            raise SystemExit(f"Outer ZIP CRC failure: {bad}")
        members = [name for name in archive.namelist() if not name.endswith("/")]
        docs = [name for name in members if name.lower().endswith((".doc", ".docx"))]
        nested = [name for name in members if name.lower().endswith(".zip")]
        if len(members) != EXPECTED_MEMBERS or len(docs) != EXPECTED_DOCUMENTS or len(nested) != EXPECTED_NESTED:
            raise SystemExit(f"Unexpected archive shape: members={len(members)} docs={len(docs)} nested={len(nested)}")
        actual = {}
        for name in docs:
            data = archive.read(name)
            actual[name] = sha256(data)
            if name not in expected:
                print(json.dumps({"unregisteredDocument": name, "sha256": actual[name]}, indent=2))
                raise SystemExit(f"Unregistered Primary 5 source document: {name}")
            if actual[name] != expected[name]:
                raise SystemExit(f"Source hash mismatch: {name}")
        missing = sorted(set(expected) - set(actual))
        if missing:
            raise SystemExit("Registered source members missing from archive: " + ", ".join(missing))
        nested_reports = []
        for name in nested:
            payload = archive.read(name)
            with zipfile.ZipFile(io.BytesIO(payload)) as term_zip:
                bad_inner = term_zip.testzip()
                if bad_inner:
                    raise SystemExit(f"Nested ZIP CRC failure: {name}:{bad_inner}")
                inner_docs = [member for member in term_zip.namelist() if not member.endswith("/") and member.lower().endswith((".doc", ".docx"))]
                nested_reports.append({"member": name, "documents": len(inner_docs), "zipIntegrity": "PASS"})
                if len(inner_docs) != 9:
                    raise SystemExit(f"Unexpected nested document count for {name}: {len(inner_docs)}")
    report = {
        "archive": ARCHIVE.name, "sha256": archive_hash, "bytes": len(archive_bytes),
        "members": EXPECTED_MEMBERS, "wordDocumentEntries": len(actual),
        "registeredSourceEntries": len(expected), "uniqueDocumentHashes": len(set(actual.values())),
        "nestedTermArchives": nested_reports, "outerZipIntegrity": "PASS",
        "allRegisteredMemberHashes": "PASS", "productionWrites": False,
    }
    rendered = json.dumps(report, indent=2) + "\n"
    print(rendered, end="")
    if args.report:
        args.report.write_text(rendered, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
