#!/usr/bin/env python3
"""Evidence stage only. Approves nothing.

Reads LMIS_LISTING_CANDIDATES.csv; for each row with a pdf_url re-downloads the file and records
HTTP status / final URL / content type / bytes / %PDF- signature / SHA-256, then (only for real PDFs)
pdfinfo, per-page text layer (first 10 pages) and OCR of pages 1-3.

Design rules (see tests/test_verify_lmis_pdfs.py):
* A failed external command is a failure (exit status, stderr captured) - never an empty success.
* Content-Type is not proof of a PDF; the downloaded bytes must start with %PDF-.
* Failed extraction / OCR is reported as such and is never read as "no curriculum information".
* A changed SHA-256 is recorded (old and new), flagged for human review, and never assumed to be the same edition.
* A month/year found in text/OCR is only an edition CLUE. It does not establish class, subject,
  curriculum edition, term or academic year. Nothing here approves or activates a curriculum.

Usage: verify-lmis-pdfs.py CANDIDATES_CSV OUT_DIR
"""
import csv
import hashlib
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

EDN = re.compile(r"(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)[\s,]*(20\d\d)", re.I)

# ---- explicit per-candidate outcomes -------------------------------------------------------------
DOWNLOAD_FAILED = "DOWNLOAD_FAILED"
HTTP_UNSUCCESSFUL = "HTTP_UNSUCCESSFUL"
EMPTY_RESPONSE = "EMPTY_RESPONSE"
NOT_A_PDF = "NOT_A_PDF"
PDF_VALIDATION_FAILED = "PDF_VALIDATION_FAILED"
PDFINFO_FAILED = "PDFINFO_FAILED"
TEXT_EXTRACTION_FAILED = "TEXT_EXTRACTION_FAILED"
OCR_FAILED = "OCR_FAILED"
VERIFIED_EDITION_UNCERTAIN = "VERIFIED_EDITION_UNCERTAIN"
VERIFIED_EVIDENCE_FOR_REVIEW = "VERIFIED_EVIDENCE_FOR_REVIEW"

# edition identification is kept apart from file identity and extraction success
EDITION_CLUE_CONSISTENT = "EDITION_CLUE_CONSISTENT"   # text layer and/or OCR agree on one month/year. Still only a clue.
EDITION_CLUE_CONFLICT = "EDITION_CLUE_CONFLICT"
EDITION_NOT_FOUND = "EDITION_NOT_FOUND"               # extraction ran fine but no month/year seen
EDITION_UNDETERMINED = "EDITION_UNDETERMINED"         # extraction/OCR did not run or failed, so absence means nothing
EDITION_NOTE = ("Month/year is a clue only; it does not establish class, subject, curriculum edition, "
                "term or academic year. Human review required.")

FIELDS = ["listing", "sn", "subject_label", "pdf_url", "http_status", "final_url", "content_type", "pdf_magic",
          "bytes", "sha256", "prior_sha256", "previous_verified_sha256", "hash_vs_prior", "pages", "pdf_title",
          "pdf_creation_date", "ocr_title_lines", "edition_text_layer", "edition_ocr", "edition_status",
          "edition_note", "stages_reached", "outcome", "failed_stage", "failure_detail", "pdfinfo_status",
          "text_status", "ocr_status", "text_chars", "ocr_chars", "human_review", "review_reason",
          "previous_outcome", "previous_edition_status", "approval_status", "class_subject_check"]


# ---- seams that tests replace ----------------------------------------------------------------------
def run_cmd(*args, timeout=300):
    """Run an external command. Returns dict(ok, returncode, stdout, stderr, error). ok only if exit status is 0."""
    try:
        p = subprocess.run(list(args), capture_output=True, text=True, timeout=timeout)
    except FileNotFoundError as e:
        return {"ok": False, "returncode": None, "stdout": "", "stderr": "", "error": f"command not found: {e}"}
    except subprocess.TimeoutExpired:
        return {"ok": False, "returncode": None, "stdout": "", "stderr": "", "error": f"timeout after {timeout}s"}
    except Exception as e:  # noqa: BLE001 - report, never swallow into an empty success
        return {"ok": False, "returncode": None, "stdout": "", "stderr": "", "error": f"{type(e).__name__}: {e}"}
    err = "" if p.returncode == 0 else f"exit status {p.returncode}"
    return {"ok": p.returncode == 0, "returncode": p.returncode, "stdout": p.stdout, "stderr": p.stderr, "error": err}


def fetch_url(url, timeout=90):
    """Download. Returns dict(http_status, final_url, content_type, body, error). Never raises."""
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return {"http_status": resp.status, "final_url": resp.geturl(),
                    "content_type": resp.headers.get("Content-Type", ""), "body": resp.read(), "error": ""}
    except urllib.error.HTTPError as e:
        return {"http_status": e.code, "final_url": e.geturl() or url,
                "content_type": e.headers.get("Content-Type", "") if e.headers else "", "body": b"", "error": f"HTTP {e.code}"}
    except Exception as e:  # noqa: BLE001
        return {"http_status": 0, "final_url": url, "content_type": "", "body": b"", "error": f"{type(e).__name__}: {e}"}


# ---- helpers ---------------------------------------------------------------------------------------
def cmd_failure(name, r):
    """Compact, useful diagnostic for a failed command result."""
    bits = [name, f"rc={r.get('returncode')}"]
    if r.get("error"):
        bits.append(r["error"])
    if r.get("stderr"):
        bits.append("stderr=" + " ".join(r["stderr"].split())[:200])
    return " ".join(bits)


def edition_clue(text):
    m = EDN.search(text or "")
    return f"{m.group(1).upper()} {m.group(2)}" if m else ""


def load_previous(out):
    """Existing verification records keyed by (listing, sn). Read before anything is rewritten."""
    path = os.path.join(out, "PDF_VERIFICATION.csv")
    if not os.path.exists(path):
        return {}
    with open(path, newline="") as fh:
        return {(r.get("listing", ""), r.get("sn", "")): r for r in csv.DictReader(fh)}


def evidence_path(base, changed, sha):
    """Never replace existing evidence with evidence from a different file."""
    if changed and os.path.exists(base):
        stem, ext = os.path.splitext(base)
        return f"{stem}_{sha[:8]}{ext}"
    return base


def write_text(path, text):
    with open(path, "w") as fh:
        fh.write(text)


def finish(o, outcome, failed_stage="", detail=""):
    o["outcome"], o["failed_stage"], o["failure_detail"] = outcome, failed_stage, detail[:400]
    o["stages_reached"] = ">".join(o["_stages"])
    del o["_stages"]
    return o


# ---- one candidate ---------------------------------------------------------------------------------
def verify_candidate(r, out, prev=None, fetch=None, run=None):
    fetch = fetch or fetch_url
    run = run or run_cmd
    prev = prev or {}
    o = {k: "" for k in FIELDS}
    o.update(listing=r["listing"], sn=r["sn"], subject_label=r["subject_label"], pdf_url=r["pdf_url"],
             prior_sha256=r.get("sha256", ""), previous_verified_sha256=prev.get("sha256", ""),
             previous_outcome=prev.get("outcome") or prev.get("stages_reached", ""),
             previous_edition_status=prev.get("edition_status", ""),
             edition_status=EDITION_UNDETERMINED, edition_note=EDITION_NOTE,
             approval_status="NOT_APPROVED", class_subject_check="NOT_ASSESSED",
             pdfinfo_status="NOT_RUN", text_status="NOT_RUN", ocr_status="NOT_RUN", hash_vs_prior="NOT_COMPARED",
             human_review="NO")
    o["_stages"] = ["DISCOVERED"]
    tag = f"{r['listing']}_{r['sn']}"

    # 1. download + HTTP
    res = fetch(r["pdf_url"])
    body = res.get("body") or b""
    o.update(http_status=res.get("http_status", 0), final_url=res.get("final_url", ""),
             content_type=res.get("content_type", ""), bytes=len(body))
    status = res.get("http_status", 0)
    if status == 0:
        return finish(o, DOWNLOAD_FAILED, "download", res.get("error", "no response"))
    if not 200 <= status < 300:
        return finish(o, HTTP_UNSUCCESSFUL, "http", f"HTTP status {status} {res.get('error', '')}".strip())

    # 2. byte-level validation (before any PDF tool runs)
    o["sha256"] = hashlib.sha256(body).hexdigest() if body else ""
    if not body:
        o["pdf_magic"] = "NO"
        return finish(o, EMPTY_RESPONSE, "download", f"HTTP {status} with an empty body")
    o["pdf_magic"] = "YES" if body[:5] == b"%PDF-" else "NO"
    if o["pdf_magic"] != "YES":
        return finish(o, NOT_A_PDF, "validation",
                      f"bytes do not start with %PDF- (content-type claimed: {o['content_type'] or 'none'}; first bytes: {body[:16]!r})")
    o["_stages"].append("DOWNLOADED_FINGERPRINTED")

    # 3. hash change vs every previously recorded hash (flag, never assume same edition)
    known = [h for h in (o["prior_sha256"], o["previous_verified_sha256"]) if h]
    if not known:
        o["hash_vs_prior"] = "NO_PRIOR_HASH"
    elif all(h == o["sha256"] for h in known):
        o["hash_vs_prior"] = "MATCH"
    else:
        o["hash_vs_prior"] = "CHANGED"
        o["human_review"] = "YES"
        o["review_reason"] = (f"SHA256_CHANGED old(candidates)={o['prior_sha256'] or '-'} "
                              f"old(previous verification)={o['previous_verified_sha256'] or '-'} new={o['sha256']}; "
                              "not assumed to be the same edition; previous status preserved in previous_* columns")
    changed = o["hash_vs_prior"] == "CHANGED"

    with tempfile.TemporaryDirectory() as td:
        p = os.path.join(td, f"{tag}.pdf")
        with open(p, "wb") as fh:
            fh.write(body)

        # 4. pdfinfo
        info = run("pdfinfo", p)
        if not info["ok"]:
            o["pdfinfo_status"] = "FAILED"
            return finish(o, PDFINFO_FAILED, "pdfinfo", cmd_failure("pdfinfo", info))
        g = lambda k: (re.search(k + r":\s*(.*)", info["stdout"]) or [None, ""])[1].strip()  # noqa: E731
        o.update(pages=g("Pages"), pdf_title=g("Title"), pdf_creation_date=g("CreationDate"))
        if not o["pages"].isdigit() or int(o["pages"]) < 1:
            o["pdfinfo_status"] = "FAILED"
            return finish(o, PDF_VALIDATION_FAILED, "pdfinfo", f"pdfinfo exited 0 but reported no valid page count: {o['pages']!r}")
        o["pdfinfo_status"] = "OK"
        o["_stages"].append("PDF_VALIDATED")
        npages = int(o["pages"])

        # 5. text layer, per page (first 10)
        tl, text_errs = "", []
        for pg in range(1, min(10, npages) + 1):
            t = run("pdftotext", "-f", str(pg), "-l", str(pg), "-layout", p, "-")
            if not t["ok"]:
                text_errs.append(cmd_failure(f"pdftotext p{pg}", t))
                continue  # a failed page is not an empty page: nothing is written for it
            write_text(evidence_path(f"{out}/toc-text/{tag}_p{pg:02d}.txt", changed, o["sha256"]), t["stdout"][:8000])
            if pg <= 4:
                tl += t["stdout"]
        o["text_chars"] = len(tl.strip())
        if text_errs:
            o["text_status"] = "FAILED"
        else:
            o["text_status"] = "OK"
            o["_stages"].append("TEXT_EXTRACTED")
        o["edition_text_layer"] = edition_clue(tl)

        # 6. render + OCR pages 1-3
        ocr, ocr_errs = "", []
        ppm = run("pdftoppm", "-r", "150", "-f", "1", "-l", "3", "-png", p, os.path.join(td, "img"))
        if not ppm["ok"]:
            ocr_errs.append(cmd_failure("pdftoppm", ppm))
        else:
            imgs = sorted(x for x in os.listdir(td) if x.startswith("img") and x.endswith(".png"))
            if not imgs:
                ocr_errs.append("pdftoppm exited 0 but produced no page images")
            for img in imgs:
                t = run("tesseract", os.path.join(td, img), "-", "--psm", "6")
                if not t["ok"]:
                    ocr_errs.append(cmd_failure(f"tesseract {img}", t))
                    continue
                ocr += t["stdout"] + "\n"
        o["ocr_chars"] = len(ocr.strip())
        if ocr_errs:
            o["ocr_status"] = "FAILED"
        else:
            o["ocr_status"] = "OK"
            o["_stages"].append("OCR_COMPLETED")
        if ocr:  # keep whatever real output exists; never write a file that implies "no text" for a failed run
            write_text(evidence_path(f"{out}/ocr/{tag}_p1-3.txt", changed, o["sha256"]), ocr[:6000])
        o["edition_ocr"] = edition_clue(ocr)
        o["ocr_title_lines"] = " | ".join([l.strip() for l in ocr.splitlines() if l.strip()][:6])[:240]

    # 7. edition clue (separate from file identity and from extraction success)
    clues = {x for x in (o["edition_text_layer"], o["edition_ocr"]) if x}
    if len(clues) > 1:
        o["edition_status"] = EDITION_CLUE_CONFLICT
    elif clues:
        o["edition_status"] = EDITION_CLUE_CONSISTENT
    elif o["text_status"] == "OK" and o["ocr_status"] == "OK":
        o["edition_status"] = EDITION_NOT_FOUND
    else:
        o["edition_status"] = EDITION_UNDETERMINED  # a failed stage proves nothing about the document

    # 8. outcome: earliest failed stage wins; success is never approval
    if text_errs:
        return finish(o, TEXT_EXTRACTION_FAILED, "text_extraction", "; ".join(text_errs))
    if ocr_errs:
        return finish(o, OCR_FAILED, "ocr", "; ".join(ocr_errs))
    if o["edition_status"] == EDITION_CLUE_CONSISTENT and not changed:
        return finish(o, VERIFIED_EVIDENCE_FOR_REVIEW)
    return finish(o, VERIFIED_EDITION_UNCERTAIN)


def main(argv):
    src, out = argv[1], argv[2]
    os.makedirs(out + "/ocr", exist_ok=True)
    os.makedirs(out + "/toc-text", exist_ok=True)
    previous = load_previous(out)  # read before the CSV is rewritten
    with open(src, newline="") as fh:
        rows = list(csv.DictReader(fh))
    with open(out + "/PDF_VERIFICATION.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        for r in rows:
            if not r.get("pdf_url"):
                continue
            w.writerow(verify_candidate(r, out, previous.get((r["listing"], r["sn"]))))
    print("done")


if __name__ == "__main__":
    main(sys.argv)
