#!/usr/bin/env python3
"""Discovery-only fetch of SS1/SS2 revised NERDC PDFs from the official LMIS host.

Runs in CI (the LMIS host is not reachable from every workstation). For every
candidate URL it records HTTP status, content type, byte size, SHA-256, page
count and extracted text. Nothing here promotes a source: output rows are
DISCOVERED (HTTP 200 + %PDF magic) or NOT_AVAILABLE. Identity (class, subject,
edition) must be confirmed afterwards from the extracted cover/title text.

Usage: python3 lmis_ss12_fetch.py OUT_DIR [MAX_INDEX]
"""
import csv
import hashlib
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

HOST = "https://lmis.nerdcportals.com.ng"
INDEX_PAGES = [
    "sss_1", "sss_2",
    "s1_core", "s1_science", "s1_humanities", "s1_business",
    "s2_core", "s2_science", "s2_humanities", "s2_business",
]
CLASS_DIRS = {"SS1": "sss_1", "SS2": "sss_2"}
UA = "Mozilla/5.0 (compatible; sts-curriculum-audit/1.0; discovery-only)"


def get(url, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.headers.get("Content-Type", ""), r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers.get("Content-Type", "") if e.headers else "", b""
        except Exception as e:  # network flake: retry
            err = repr(e)
            time.sleep(2 * (attempt + 1))
    return 0, "ERROR:" + err, b""


def pdf_pages(path):
    try:
        out = subprocess.run(["pdfinfo", path], capture_output=True, text=True, timeout=60).stdout
        m = re.search(r"^Pages:\s+(\d+)", out, re.M)
        title = re.search(r"^Title:\s+(.*)$", out, re.M)
        return (m.group(1) if m else ""), (title.group(1).strip() if title else "")
    except Exception:
        return "", ""


def main():
    out = sys.argv[1]
    max_index = int(sys.argv[2]) if len(sys.argv) > 2 else 40
    os.makedirs(f"{out}/pdf", exist_ok=True)
    os.makedirs(f"{out}/txt", exist_ok=True)
    os.makedirs(f"{out}/index", exist_ok=True)

    links = set()
    with open(f"{out}/INDEX_PAGES.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["url", "http_status", "content_type", "bytes", "pdf_links_found"])
        for page in INDEX_PAGES:
            url = f"{HOST}/{page}"
            status, ctype, body = get(url)
            text = body.decode("utf-8", "replace")
            with open(f"{out}/index/{page}.html", "w") as ph:
                ph.write(text)
            found = set(re.findall(r'href=["\']([^"\']+\.pdf)["\']', text, re.I))
            abs_found = set()
            for href in found:
                if href.startswith("http"):
                    abs_found.add(href)
                else:
                    abs_found.add(f"{HOST}/{href.lstrip('./').lstrip('/')}")
            links |= abs_found
            w.writerow([url, status, ctype, len(body), len(abs_found)])

    candidates = {}
    for cls, d in CLASS_DIRS.items():
        for i in range(1, max_index + 1):
            candidates[f"{HOST}/{d}/necurrdc/{i}.pdf"] = (cls, f"probe:{i}")
    for url in sorted(links):
        if url not in candidates:
            cls = "SS1" if "sss_1" in url else "SS2" if "sss_2" in url else "UNKNOWN"
            candidates[url] = (cls, "index_link")

    with open(f"{out}/LMIS_SS12_FETCH.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["class_dir", "url", "found_via", "listed_on_index", "http_status", "content_type",
                    "bytes", "sha256", "pdf_magic", "pages", "pdf_title_meta", "local_name", "status"])
        for url, (cls, via) in sorted(candidates.items(), key=lambda kv: (kv[1][0], kv[0])):
            status, ctype, body = get(url, timeout=120)
            is_pdf = body[:4] == b"%PDF"
            sha = hashlib.sha256(body).hexdigest() if body else ""
            pages = title = local = ""
            if status == 200 and is_pdf:
                m = re.search(r"/(sss_\d)/necurrdc/(\d+)\.pdf$", url)
                local = f"{m.group(1)}_{m.group(2)}.pdf" if m else re.sub(r"[^A-Za-z0-9._-]", "_", url.split("/", 3)[-1])
                p = f"{out}/pdf/{local}"
                with open(p, "wb") as ph:
                    ph.write(body)
                pages, title = pdf_pages(p)
                subprocess.run(["pdftotext", "-layout", p, f"{out}/txt/{local[:-4]}.txt"], timeout=180)
                row_status = "DISCOVERED"
            else:
                row_status = "NOT_AVAILABLE"
            w.writerow([cls, url, via, "yes" if url in links else "no", status, ctype, len(body), sha,
                        "yes" if is_pdf else "no", pages, title, local, row_status])
            time.sleep(0.5)


if __name__ == "__main__":
    main()
