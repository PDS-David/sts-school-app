"""Guards docs/curriculum/jss1-jss2-revised/TRADE_PDF_RECONCILIATION.md against over-claiming.
Run: python3 -m unittest tests.test_trade_reconciliation_report"""
import csv
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, "docs", "curriculum", "jss1-jss2-revised")
REPORT = os.path.join(D, "TRADE_PDF_RECONCILIATION.md")
GAPS = ["Igbo", "Arabic", "French", "Computer Hardware and GSM"]


def _rows(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


class TradeReconciliationReport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = open(REPORT, encoding="utf-8").read()
        cls.cands = _rows(os.path.join(D, "discovery/listing-candidates/LMIS_LISTING_CANDIDATES.csv"))
        cls.trades = [r for r in cls.cands if "TRADES" in r["listing"] and r["pdf_url"]]
        cls.table = [l for l in cls.text.splitlines() if re.match(r"\| \d+ \|", l)]

    def test_all_11_trade_candidates_in_table_with_recorded_hash_prefix(self):
        self.assertEqual(len(self.trades), 11)
        self.assertEqual(len(self.table), 11)
        for r in self.trades:
            self.assertEqual(sum(r["sha256"][:12] in l for l in self.table), 1, r["pdf_url"])

    def test_no_row_claims_edition_review_approval_or_student_readiness(self):
        for l in self.table:
            cells = [c.strip() for c in l.strip("|").split("|")]
            edition, topics, review, approved, ready = cells[8], cells[9], cells[10], cells[11], cells[12]
            self.assertTrue(edition.startswith("UNRESOLVED"), l)
            self.assertEqual((topics, review, approved, ready), ("NO",) * 4, l)

    def test_bytes_not_claimed_available_unless_a_pdf_is_tracked(self):
        pdfs = [os.path.join(dp, f) for dp, _, fs in os.walk(ROOT) if ".git" not in dp for f in fs if f.lower().endswith(".pdf")]
        if not pdfs:
            for l in self.table:
                self.assertIn("| NO (not in repo/env) |", l)

    def test_jss2_gaps_listed_unresolved_and_not_declared_nonexistent(self):
        sec = self.text.split("## 5.")[1].split("## 6.")[0]
        for g in GAPS:
            self.assertIn(g, sec)
        self.assertIn("UNRESOLVED", sec)
        self.assertIn("not evidence that no official document exists", sec)

    def test_report_has_no_positive_approval_claims(self):
        # Only negated mentions ("nothing here is approved") are allowed, so drop negated sentences first.
        sentences = re.split(r"(?<=[.!?])\s+|\n", self.text.lower())
        low = "\n".join(x for x in sentences if not re.search(r"\b(nothing|no|not|none|never)\b", x))
        for bad in ["is approved", "are approved", "nerdc approved", "is ready for student", "are ready for student", "edition established: yes"]:
            self.assertNotIn(bad, low)
        self.assertIn("nothing in this report is ready for student use", self.text.lower())

    def test_trade_hashes_not_promoted_to_official_manifest(self):
        official = open(os.path.join(ROOT, "docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv"), encoding="utf-8").read()
        for r in self.trades:
            self.assertNotIn(r["sha256"], official)


if __name__ == "__main__":
    unittest.main()
