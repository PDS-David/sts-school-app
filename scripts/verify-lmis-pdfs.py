#!/usr/bin/env python3
"""Evidence stage: DOWNLOADED_FINGERPRINTED + EDITION_TITLE_FROM_DOCUMENT. Does not approve anything.
Reads LMIS_LISTING_CANDIDATES.csv; for each row with a pdf_url re-downloads and records HTTP/final URL/content-type/%PDF magic/
bytes/SHA-256/pages/metadata, OCRs pages 1-3 for title+edition, and saves per-page text of the first 10 pages (contents pages)."""
import csv, hashlib, os, re, subprocess, sys, urllib.request, urllib.error
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out + "/ocr", exist_ok=True); os.makedirs(out + "/toc-text", exist_ok=True)
EDN = re.compile(r"(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)[\s,]*(20\d\d)", re.I)
def run(*a): return subprocess.run(a, capture_output=True, text=True).stdout
rows = list(csv.DictReader(open(src)))
F = ["listing","sn","subject_label","pdf_url","http_status","final_url","content_type","pdf_magic","bytes","sha256","prior_sha256","hash_vs_prior","pages","pdf_title","pdf_creation_date","ocr_title_lines","edition_text_layer","edition_ocr","edition_status","stages_reached"]
with open(out + "/PDF_VERIFICATION.csv", "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=F); w.writeheader()
    for r in rows:
        if not r.get("pdf_url"): continue
        o = {k: "" for k in F}; o.update(listing=r["listing"], sn=r["sn"], subject_label=r["subject_label"], pdf_url=r["pdf_url"], prior_sha256=r["sha256"])
        try:
            req = urllib.request.Request(r["pdf_url"], headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=90) as resp:
                b = resp.read(); o.update(http_status=resp.status, final_url=resp.geturl(), content_type=resp.headers.get("Content-Type", ""))
        except urllib.error.HTTPError as e: o.update(http_status=e.code, final_url=r["pdf_url"]); w.writerow(o); continue
        except Exception as e: o.update(http_status=0, final_url=str(e)[:80]); w.writerow(o); continue
        tag = f"{r['listing']}_{r['sn']}"; p = f"/tmp/{tag}.pdf"; open(p, "wb").write(b)
        o["pdf_magic"] = "YES" if b[:5] == b"%PDF-" else "NO"; o["bytes"] = len(b); o["sha256"] = hashlib.sha256(b).hexdigest()
        o["hash_vs_prior"] = "MATCH" if o["sha256"] == r["sha256"] else "CHANGED"
        info = run("pdfinfo", p); g = lambda k: (re.search(k + r":\s*(.*)", info) or [None, ""])[1].strip()
        o["pages"] = g("Pages"); o["pdf_title"] = g("Title"); o["pdf_creation_date"] = g("CreationDate")
        stages = ["DISCOVERED", "DOWNLOADED_FINGERPRINTED"] if o["pdf_magic"] == "YES" and o["pages"] else ["DISCOVERED"]
        # text layer per page (first 10) -> contents evidence
        tl = ""
        for pg in range(1, min(10, int(o["pages"] or 0)) + 1):
            t = run("pdftotext", "-f", str(pg), "-l", str(pg), "-layout", p, "-")
            open(f"{out}/toc-text/{tag}_p{pg:02d}.txt", "w").write(t[:8000])
            if pg <= 4: tl += t
        m = EDN.search(tl); o["edition_text_layer"] = f"{m.group(1).upper()} {m.group(2)}" if m else ""
        # OCR pages 1-3
        ocr = ""
        run("pdftoppm", "-r", "150", "-f", "1", "-l", "3", "-png", p, f"/tmp/{tag}_img")
        for img in sorted(x for x in os.listdir("/tmp") if x.startswith(f"{tag}_img") and x.endswith(".png")):
            ocr += run("tesseract", "/tmp/" + img, "-", "--psm", "6") + "\n"
            os.remove("/tmp/" + img)
        open(f"{out}/ocr/{tag}_p1-3.txt", "w").write(ocr[:6000])
        m = EDN.search(ocr); o["edition_ocr"] = f"{m.group(1).upper()} {m.group(2)}" if m else ""
        o["ocr_title_lines"] = " | ".join([l.strip() for l in ocr.splitlines() if l.strip()][:6])[:240]
        e = {x for x in (o["edition_text_layer"], o["edition_ocr"]) if x}
        o["edition_status"] = "EDITION_CONSISTENT" if len(e) == 1 else ("EDITION_CONFLICT" if e else "EDITION_NOT_FOUND")
        if e and len(e) == 1: stages.append("EDITION_TITLE_FROM_DOCUMENT")
        o["stages_reached"] = ">".join(stages); os.remove(p); w.writerow(o)
print("done")
