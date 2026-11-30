"""Evidence tests for the received SS3 First Term Economics and Mathematics DOCX files.

These tests protect the verification records only. They never select an
authoritative version and never import instructional content.
"""
import csv
import hashlib
import json
import os
import re
import unittest
import zipfile

ROOT = os.path.join(os.path.dirname(__file__), "..")
SOURCES = os.path.join(ROOT, "docs", "ss23", "sources")
TERM1 = os.path.join(SOURCES, "received-20261113", "ss3", "term1")

EXPECTED = {
    "economics": {
        "file": "1ST_TERM_S3_ECONOMICS.docx",
        "sha256": "f570f1ad257dc4018c8bec787d1b30ce90312ed01c80cc953ce26b71de10d03c",
        "bytes": 767596,
        "old_id": "SS23-SRC-ab8b06a3d112",
        "scheme_items": 10,
    },
    "mathematics": {
        "file": "MATHS.docx",
        "sha256": "5dfe73c71d665b8aab42464972b7996611cc7dabbeb36b164648be8fb7cd7d45",
        "bytes": 1209620,
        "old_id": "SS23-SRC-7c68878f7df2",
        "scheme_items": 13,
    },
}


def read_csv(name):
    with open(os.path.join(SOURCES, name), newline="", encoding="utf8") as handle:
        return list(csv.DictReader(handle))


def paragraphs(path):
    xml = zipfile.ZipFile(path).read("word/document.xml").decode("utf8")
    out = []
    for para in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S):
        text = "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", para)).strip()
        if text:
            out.append(text)
    return out


def norm(text):
    return re.sub(r"^\d+\.\s*", "", text).strip().rstrip(".").strip().lower()


def scheme_items(subject):
    paras = paragraphs(os.path.join(TERM1, EXPECTED[subject]["file"]))
    if subject == "economics":
        start = paras.index("SCHEME OF WORK") + 1
        end = paras.index("REFERENCE BOOKS")
    else:
        start = paras.index("FIRST TERM") + 1
        end = paras.index("WEEK ONE")
    return paras[start:end]


class ReceivedSs3T1Tests(unittest.TestCase):
    def test_stored_bytes_match_recorded_hashes(self):
        for subject, exp in EXPECTED.items():
            with open(os.path.join(TERM1, exp["file"]), "rb") as handle:
                data = handle.read()
            self.assertEqual(len(data), exp["bytes"], subject)
            self.assertEqual(hashlib.sha256(data).hexdigest(), exp["sha256"], subject)

    def test_provenance_rows_agree_with_receipt_diffs(self):
        prov = {r["subject"]: r for r in read_csv("RECEIVED_SS3_T1_PROVENANCE_20261130.csv")}
        diffs = [r for r in read_csv("RECEIPT_DIFFS_20261113.csv")
                 if r["class"] == "SS3" and r["term"] == "1st Term"]
        by_new = {r["received_sha256"]: r for r in diffs}
        self.assertEqual(set(prov), set(EXPECTED))
        for subject, exp in EXPECTED.items():
            row = prov[subject]
            self.assertEqual(row["sha256"], exp["sha256"])
            self.assertEqual(int(row["bytes"]), exp["bytes"])
            self.assertEqual(row["earlier_registered_source_id"], exp["old_id"])
            diff = by_new[exp["sha256"]]
            self.assertEqual(diff["existing_source_id"], exp["old_id"])
            self.assertEqual(diff["received_candidate_source_id"], row["source_id"])

    def test_no_version_is_selected_and_no_nerdc_url_is_invented(self):
        for row in read_csv("RECEIVED_SS3_T1_PROVENANCE_20261130.csv"):
            self.assertEqual(row["version_disposition"], "PENDING_OWNER_VERSION_DECISION")
            self.assertEqual(row["official_nerdc_url"], "NOT_ESTABLISHED")
        for row in read_csv("RECEIPT_DIFFS_20261113.csv"):
            self.assertEqual(row["status"], "PENDING_OWNER_VERSION_DECISION")

    def test_files_contain_no_embedded_hyperlinks(self):
        for exp in EXPECTED.values():
            z = zipfile.ZipFile(os.path.join(TERM1, exp["file"]))
            rels = z.read("word/_rels/document.xml.rels").decode("utf8")
            self.assertNotIn('TargetMode="External"', rels, exp["file"])

    def test_every_scheme_item_has_a_comparison_row(self):
        rows = read_csv("SS3_T1_ECON_MATHS_TOPIC_COMPARISON_20261130.csv")
        for subject, exp in EXPECTED.items():
            items = scheme_items(subject)
            self.assertEqual(len(items), exp["scheme_items"], subject)
            mine = [r for r in rows if r["subject"] == subject]
            self.assertEqual(len(mine), len(items), subject)
            for pos, (item, row) in enumerate(zip(items, mine), start=1):
                self.assertEqual(int(row["scheme_position"]), pos)
                self.assertEqual(norm(row["scheme_topic"]), norm(item), subject)

    def test_earlier_version_is_never_reported_as_compared(self):
        for row in read_csv("SS3_T1_ECON_MATHS_TOPIC_COMPARISON_20261130.csv"):
            self.assertEqual(row["earlier_version_status"], "NOT_COMPARABLE_OLD_BYTES_UNAVAILABLE")

    def test_known_gaps_stay_recorded(self):
        rows = read_csv("SS3_T1_ECON_MATHS_TOPIC_COMPARISON_20261130.csv")
        status = {(r["subject"], int(r["scheme_position"])): r["received_body_status"] for r in rows}
        self.assertEqual(status[("economics", 1)], "ABSENT")
        self.assertEqual(status[("economics", 2)], "DAMAGED_OR_TRUNCATED")
        self.assertEqual(status[("mathematics", 3)], "ABSENT")
        self.assertEqual(status[("mathematics", 6)], "DAMAGED_OR_TRUNCATED")

    def test_old_registered_rows_remain_in_registry_and_received_ones_do_not(self):
        path = os.path.join(ROOT, "backend", "src", "db", "ss23", "sourceRegistry.json")
        if not os.path.exists(path):
            self.skipTest("sourceRegistry.json not present on this branch")
        with open(path, encoding="utf8") as handle:
            ids = {r["source_id"] for r in json.load(handle)}
        for exp in EXPECTED.values():
            self.assertIn(exp["old_id"], ids)
        self.assertNotIn("SS23-SRC-f570f1ad257d", ids)
        self.assertNotIn("SS23-SRC-5dfe73c71d66", ids)


if __name__ == "__main__":
    unittest.main()
