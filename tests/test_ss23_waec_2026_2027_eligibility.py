import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTER_PATH = ROOT / "docs/ss23/ss3-exam-prep/SS3_EXAM_PREP_SUBJECT_REGISTER.json"
MANIFEST_PATH = ROOT / "docs/ss23/ss3-exam-prep/SS3_SYLLABUS_SOURCE_MANIFEST.json"


class SS3WaecEligibilityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.register = json.loads(REGISTER_PATH.read_text(encoding="utf-8"))
        cls.manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        cls.subjects = {item["canonical_subject"]: item for item in cls.register["subjects"]}
        cls.sources = {item["source_id"]: item for item in cls.manifest["sources"]}

    def test_waec_entry_page_is_eligibility_evidence_not_a_syllabus(self):
        source = self.sources["EXAM-WAEC-ENTRY-REGS-2026-2027"]
        self.assertEqual(source["kind"], "OFFICIAL_WEB_PAGE")
        self.assertEqual(source["retrieval_status"], "OPENED")
        self.assertIsNone(source["sha256"])
        self.assertEqual(source["fingerprint_status"], "NOT_VERIFIED")
        self.assertFalse(source["topics_extracted"])
        self.assertFalse(source["topics_reviewed_and_approved"])

    def test_2026_2027_core_and_subject_selection_rules_are_recorded(self):
        summary = self.register["waec_2026_2027_eligibility_summary"]
        self.assertEqual(summary["core_subjects"], ["English Language", "General Mathematics"])
        self.assertEqual(summary["additional_subject_selection"], {"minimum": 6, "maximum": 7})
        self.assertEqual(summary["total_subject_selection"], {"minimum": 8, "maximum": 9})
        self.assertIn("Digital Technologies", summary["not_examined_until_2028"])
        self.assertIn("Citizenship and Heritage Studies", summary["not_examined_until_2028"])

    def test_all_21_school_subjects_have_separate_waec_entry_status(self):
        self.assertEqual(len(self.subjects), 21)
        statuses = [item["waec_2026_2027_entry_status"] for item in self.subjects.values()]
        self.assertEqual(statuses.count("EXACT_LISTED"), 13)
        self.assertEqual(statuses.count("ALIAS_MATCH_PENDING_CONFIRMATION"), 5)
        self.assertEqual(statuses.count("NOT_LISTED"), 3)

    def test_aliases_are_not_promoted_to_confirmed_exam_eligibility(self):
        for name in ["Agricultural Science", "Financial Accounting", "Food and Nutrition", "Literature", "Mathematics"]:
            item = self.subjects[name]
            self.assertEqual(item["waec_2026_2027_entry_status"], "ALIAS_MATCH_PENDING_CONFIRMATION")
            note = item["waec_2026_2027_mapping_note"].lower()
            self.assertIn("do not treat as confirmed", note)
            self.assertIn("owner/subject lead verifies equivalence", note)

    def test_unlisted_subjects_are_not_assumed_ineligible_for_other_boards(self):
        for name in ["Bookkeeping", "Civic Education", "Data Processing"]:
            item = self.subjects[name]
            self.assertEqual(item["waec_2026_2027_entry_status"], "NOT_LISTED")
            self.assertFalse(item["approved_for_student_delivery"])
            self.assertNotEqual(item["official_syllabus_status"], "FINGERPRINT_VERIFIED")
        self.assertIn("2028", self.subjects["Civic Education"]["waec_2026_2027_mapping_note"])

    def test_eligibility_evidence_does_not_open_student_delivery(self):
        for item in self.register["subjects"]:
            self.assertFalse(item["approved_for_student_delivery"])
            self.assertNotEqual(item["official_syllabus_status"], "FINGERPRINT_VERIFIED")
            self.assertEqual(item["term3_status"], "BLOCKED_NO_VERIFIED_BOARD_SYLLABUS")


if __name__ == "__main__":
    unittest.main()
