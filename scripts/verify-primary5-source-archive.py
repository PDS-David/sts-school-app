#!/usr/bin/env python3
"""Read-only verification of the owner-supplied Primary 5 source archive."""
import argparse
import csv
import hashlib
import io
import json
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "docs/curriculum/source-archives/primary/BASIC_FIVE-20260506T172525Z-3-001.zip"
REGISTER = ROOT / "docs/curriculum/primary1-6/PRIMARY1_6_SOURCE_HASHES.csv"
EXPECTED_ARCHIVE_SHA256 = "1cb76583aaa8ecf145e1cd394a3c72be06c34432f625b45c61f6d3af4fe8e4b4"
EXPECTED_MEMBERS = 46
EXPECTED_DOCUMENTS = 42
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
        transient_office_files = [name for name in members if name.lower().endswith((".doc", ".docx")) and name.rsplit("/", 1)[-1].startswith("~$")]
        docs = [name for name in members if name.lower().endswith((".doc", ".docx")) and not name.rsplit("/", 1)[-1].startswith("~$")]
        if transient_office_files != ["BASIC FIVE/1st Term Basic 5/~$Y 5 Maths Ist term.docx"]:
            raise SystemExit("Unexpected Primary 5 Office lock-file entries: " + repr(transient_office_files))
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
        phe_member = "BASIC FIVE/3rd Term Basic 5/Pry 5 PHE 3rd term enote.docx"
        phe_bytes = archive.read(phe_member)
        if sha256(phe_bytes) != "9a69d3184c7e79b49aa0be291a8e90603df6f8d8d3954b55e5beabf6bab1f700":
            raise SystemExit("Primary 5 PHE Third-Term source hash mismatch.")
        with zipfile.ZipFile(io.BytesIO(phe_bytes)) as phe_docx:
            document_xml = ET.fromstring(phe_docx.read("word/document.xml"))
            word_text = " ".join(node.text or "" for node in document_xml.iter("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t"))
        phe_contexts = {}
        for heading in ("WAYS OF TAKING DRUGS", "ALCOHOL AND TOBACCO", "MARTIAL ARTS"):
            index = word_text.casefold().find(heading.casefold())
            phe_contexts[heading] = re.sub(r"\\s+", " ", word_text[index:index + 650]).strip() if index >= 0 else None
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
        "nestedTermArchives": nested_reports, "excludedTransientOfficeFiles": [{"member": transient_office_files[0], "reason": "Microsoft Office lock file; not a curriculum source"}], "pheThirdTermSourceContext": phe_contexts, "outerZipIntegrity": "PASS",
        "allRegisteredMemberHashes": "PASS", "productionWrites": False,
    }
    rendered = json.dumps(report, indent=2) + "\n"
    print(rendered, end="")
    if args.report:
        args.report.write_text(rendered, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
