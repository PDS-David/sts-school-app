"""Tests for scripts/verify-lmis-pdfs.py. Network and external commands are fully mocked: no live LMIS access."""
import csv
import hashlib
import importlib.util
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(__file__)
_spec = importlib.util.spec_from_file_location("verify_lmis_pdfs", os.path.join(HERE, "..", "scripts", "verify-lmis-pdfs.py"))
V = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(V)

PDF = b"%PDF-1.7\nfake pdf bytes for tests\n%%EOF"
PDF_SHA = hashlib.sha256(PDF).hexdigest()
ROW = {"listing": "JSS1", "sn": "1", "subject_label": "English Studies",
       "pdf_url": "https://lmis.example.test/jss_1/necurrdc/1.pdf", "sha256": PDF_SHA}


def ok(stdout="", **kw):
    return {"ok": True, "returncode": 0, "stdout": stdout, "stderr": "", "error": "", **kw}


def bad(stderr="boom", rc=1):
    return {"ok": False, "returncode": rc, "stdout": "", "stderr": stderr, "error": f"exit status {rc}"}


def resp(body=PDF, status=200, ctype="application/pdf", final="https://lmis.example.test/final.pdf", error=""):
    return lambda url: {"http_status": status, "final_url": final, "content_type": ctype, "body": body, "error": error}


class FakeRun:
    """Mocks pdfinfo / pdftotext / pdftoppm / tesseract. Override a tool with a result dict or a callable."""

    def __init__(self, pdfinfo=None, pdftotext=None, pdftoppm=None, tesseract=None, text="", ocr=""):
        self.pdfinfo = pdfinfo or ok("Title: T\nPages: 5\nCreationDate: Thu Sep 18 2025\n")
        self.pdftotext = pdftotext or ok(text)
        self.pdftoppm = pdftoppm
        self.tesseract = tesseract or ok(ocr)
        self.calls = []

    def __call__(self, *a, **kw):
        self.calls.append(a[0])
        if a[0] == "pdfinfo":
            return self.pdfinfo
        if a[0] == "pdftotext":
            return self.pdftotext
        if a[0] == "pdftoppm":
            if self.pdftoppm:
                return self.pdftoppm
            prefix = a[-1]  # <tmpdir>/img
            for i in (1, 2, 3):
                with open(f"{prefix}-{i}.png", "wb") as fh:
                    fh.write(b"png")
            return ok()
        if a[0] == "tesseract":
            return self.tesseract
        raise AssertionError(f"unexpected command {a}")


class VerifyTests(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.out = self._td.name
        os.makedirs(self.out + "/ocr")
        os.makedirs(self.out + "/toc-text")

    def tearDown(self):
        self._td.cleanup()

    def verify(self, fetch=None, run=None, row=None, prev=None):
        return V.verify_candidate(row or ROW, self.out, prev, fetch=fetch or resp(), run=run or FakeRun())

    # 1
    def test_valid_pdf_bytes_are_fingerprinted_and_recorded(self):
        o = self.verify(run=FakeRun(text="NEW REVISED CURRICULUM SEPTEMBER 2025", ocr="SEPTEMBER 2025"))
        self.assertEqual(o["http_status"], 200)
        self.assertEqual(o["final_url"], "https://lmis.example.test/final.pdf")
        self.assertEqual(o["content_type"], "application/pdf")
        self.assertEqual(o["bytes"], len(PDF))
        self.assertEqual(o["sha256"], PDF_SHA)
        self.assertEqual(o["pdf_magic"], "YES")
        self.assertEqual(o["pages"], "5")
        self.assertEqual((o["pdfinfo_status"], o["text_status"], o["ocr_status"]), ("OK", "OK", "OK"))
        self.assertEqual(o["hash_vs_prior"], "MATCH")

    # 2
    def test_empty_download_is_a_failure_and_runs_no_tools(self):
        run = FakeRun()
        o = self.verify(fetch=resp(body=b""), run=run)
        self.assertEqual(o["outcome"], V.EMPTY_RESPONSE)
        self.assertEqual(o["bytes"], 0)
        self.assertEqual(run.calls, [])

    # 3
    def test_html_with_http_200_and_pdf_content_type_is_not_a_pdf(self):
        run = FakeRun()
        o = self.verify(fetch=resp(body=b"<html>Access denied</html>", ctype="application/pdf"), run=run)
        self.assertEqual(o["outcome"], V.NOT_A_PDF)
        self.assertEqual(o["pdf_magic"], "NO")
        self.assertEqual(o["http_status"], 200)
        self.assertTrue(o["sha256"])
        self.assertEqual(run.calls, [], "no PDF tool or OCR may run on non-PDF bytes")

    # 4
    def test_unsuccessful_http_response(self):
        run = FakeRun()
        o = self.verify(fetch=resp(body=b"", status=403, ctype="text/html", error="HTTP 403"), run=run)
        self.assertEqual(o["outcome"], V.HTTP_UNSUCCESSFUL)
        self.assertEqual(o["http_status"], 403)
        self.assertEqual(run.calls, [])

    def test_network_exception_is_download_failed(self):
        o = self.verify(fetch=resp(body=b"", status=0, final=ROW["pdf_url"], error="URLError: timed out"))
        self.assertEqual(o["outcome"], V.DOWNLOAD_FAILED)
        self.assertIn("timed out", o["failure_detail"])

    # 5
    def test_pdfinfo_failure_stops_before_extraction(self):
        run = FakeRun(pdfinfo=bad("Syntax Error: Couldn't read xref table"))
        o = self.verify(run=run)
        self.assertEqual(o["outcome"], V.PDFINFO_FAILED)
        self.assertEqual(o["failed_stage"], "pdfinfo")
        self.assertIn("xref", o["failure_detail"])
        self.assertEqual(o["pdfinfo_status"], "FAILED")
        self.assertEqual(o["pages"], "")
        self.assertEqual(run.calls, ["pdfinfo"])

    def test_pdfinfo_exit_zero_without_pages_is_validation_failure(self):
        o = self.verify(run=FakeRun(pdfinfo=ok("Title: x\n")))
        self.assertEqual(o["outcome"], V.PDF_VALIDATION_FAILED)

    def test_missing_tool_is_a_failure_not_empty_output(self):
        def missing(*a, **kw):
            return {"ok": False, "returncode": None, "stdout": "", "stderr": "", "error": "command not found: pdfinfo"}
        o = self.verify(run=missing)
        self.assertEqual(o["outcome"], V.PDFINFO_FAILED)
        self.assertIn("command not found", o["failure_detail"])

    # 6
    def test_pdftotext_failure_is_not_empty_text_and_edition_is_undetermined(self):
        o = self.verify(run=FakeRun(pdftotext=bad("Command Line Error", rc=99), ocr="SEPTEMBER 2025"))
        self.assertEqual(o["outcome"], V.TEXT_EXTRACTION_FAILED)
        self.assertEqual(o["text_status"], "FAILED")
        self.assertEqual(o["failed_stage"], "text_extraction")
        self.assertIn("rc=99", o["failure_detail"])
        self.assertEqual(os.listdir(self.out + "/toc-text"), [], "a failed page must not be saved as an empty page")
        self.assertNotEqual(o["edition_status"], V.EDITION_NOT_FOUND)

    # 7
    def test_tesseract_failure_is_ocr_failed_not_no_curriculum_text(self):
        o = self.verify(run=FakeRun(text="plain text, no date", tesseract=bad("Error opening data file")))
        self.assertEqual(o["outcome"], V.OCR_FAILED)
        self.assertEqual(o["ocr_status"], "FAILED")
        self.assertEqual(o["text_status"], "OK")
        self.assertEqual(o["failed_stage"], "ocr")
        self.assertIn("tesseract", o["failure_detail"])
        self.assertEqual(o["edition_status"], V.EDITION_UNDETERMINED)
        self.assertNotEqual(o["edition_status"], V.EDITION_NOT_FOUND)
        self.assertEqual(os.listdir(self.out + "/ocr"), [])

    def test_pdftoppm_failure_is_ocr_failed(self):
        o = self.verify(run=FakeRun(pdftoppm=bad("render error")))
        self.assertEqual(o["outcome"], V.OCR_FAILED)
        self.assertIn("pdftoppm", o["failure_detail"])

    # 8
    def test_changed_hash_is_flagged_old_and_new_recorded_previous_status_kept(self):
        row = dict(ROW, sha256="a" * 64)
        prev = {"sha256": "b" * 64, "outcome": "VERIFIED_EVIDENCE_FOR_REVIEW", "edition_status": "EDITION_CLUE_CONSISTENT"}
        o = self.verify(row=row, prev=prev, run=FakeRun(text="SEPTEMBER 2025", ocr="SEPTEMBER 2025"))
        self.assertEqual(o["hash_vs_prior"], "CHANGED")
        self.assertEqual(o["human_review"], "YES")
        self.assertEqual(o["prior_sha256"], "a" * 64)
        self.assertEqual(o["previous_verified_sha256"], "b" * 64)
        self.assertEqual(o["sha256"], PDF_SHA)
        for h in ("a" * 64, "b" * 64, PDF_SHA):
            self.assertIn(h, o["review_reason"])
        self.assertEqual(o["previous_outcome"], "VERIFIED_EVIDENCE_FOR_REVIEW")
        self.assertEqual(o["previous_edition_status"], "EDITION_CLUE_CONSISTENT")
        self.assertEqual(o["outcome"], V.VERIFIED_EDITION_UNCERTAIN, "new bytes are not automatically the same edition")

    def test_changed_hash_does_not_overwrite_existing_evidence_files(self):
        existing = self.out + "/toc-text/JSS1_1_p01.txt"
        open(existing, "w").write("OLD EVIDENCE")
        row = dict(ROW, sha256="a" * 64)
        self.verify(row=row, run=FakeRun(text="NEW TEXT"))
        self.assertEqual(open(existing).read(), "OLD EVIDENCE")
        self.assertTrue(any(f.startswith("JSS1_1_p01_" + PDF_SHA[:8]) for f in os.listdir(self.out + "/toc-text")))

    # 9
    def test_missing_edition_evidence_is_uncertain(self):
        o = self.verify(run=FakeRun(text="no date here", ocr="nor here"))
        self.assertEqual(o["edition_status"], V.EDITION_NOT_FOUND)
        self.assertEqual(o["outcome"], V.VERIFIED_EDITION_UNCERTAIN)

    def test_conflicting_edition_clues_are_uncertain(self):
        o = self.verify(run=FakeRun(text="SEPTEMBER 2025", ocr="JANUARY 2024"))
        self.assertEqual(o["edition_status"], V.EDITION_CLUE_CONFLICT)
        self.assertEqual(o["outcome"], V.VERIFIED_EDITION_UNCERTAIN)

    # 10
    def test_success_never_claims_approval_or_class_subject_or_edition_proof(self):
        o = self.verify(run=FakeRun(text="SEPTEMBER 2025", ocr="SEPTEMBER 2025"))
        self.assertEqual(o["outcome"], V.VERIFIED_EVIDENCE_FOR_REVIEW)
        self.assertEqual(o["edition_status"], V.EDITION_CLUE_CONSISTENT)
        self.assertEqual(o["approval_status"], "NOT_APPROVED")
        self.assertEqual(o["class_subject_check"], "NOT_ASSESSED")
        self.assertIn("clue only", o["edition_note"])
        self.assertIn("does not establish class, subject", o["edition_note"])
        self.assertNotIn("APPROVED", o["outcome"].replace("NOT_APPROVED", ""))

    # end-to-end main(): previous CSV is read before being rewritten
    def test_main_carries_previous_status_forward(self):
        src = self.out + "/cand.csv"
        with open(src, "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(ROW))
            w.writeheader()
            w.writerow(dict(ROW, sha256="a" * 64))
        outdir = self.out + "/ev"
        os.makedirs(outdir)
        with open(outdir + "/PDF_VERIFICATION.csv", "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=["listing", "sn", "sha256", "edition_status", "stages_reached"])
            w.writeheader()
            w.writerow({"listing": "JSS1", "sn": "1", "sha256": "c" * 64, "edition_status": "EDITION_CONSISTENT",
                        "stages_reached": "DISCOVERED>DOWNLOADED_FINGERPRINTED"})
        orig_fetch, orig_run = V.fetch_url, V.run_cmd
        V.fetch_url, V.run_cmd = resp(), FakeRun(text="SEPTEMBER 2025", ocr="SEPTEMBER 2025")
        try:
            V.main(["x", src, outdir])
        finally:
            V.fetch_url, V.run_cmd = orig_fetch, orig_run
        rows = list(csv.DictReader(open(outdir + "/PDF_VERIFICATION.csv")))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["previous_verified_sha256"], "c" * 64)
        self.assertEqual(rows[0]["previous_edition_status"], "EDITION_CONSISTENT")
        self.assertEqual(rows[0]["hash_vs_prior"], "CHANGED")
        self.assertEqual(rows[0]["human_review"], "YES")


if __name__ == "__main__":
    unittest.main()
