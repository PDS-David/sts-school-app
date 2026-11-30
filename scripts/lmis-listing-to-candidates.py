#!/usr/bin/env python3
"""Discovery only. Parse LMIS listing tables (jss_1, jss_2, j1_trades, j2_trades), follow each viewer link to its
iframe PDF, download, and record size/SHA-256/page count/cover text. Never marks anything verified."""
import csv, hashlib, os, re, subprocess, sys, urllib.request, urllib.error, html
BASE = "https://lmis.nerdcportals.com.ng"
out = sys.argv[1]; os.makedirs(out + "/cover-text", exist_ok=True)
def get(u, binary=False):
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: b = r.read(); return r.status, b
    except urllib.error.HTTPError as e: return e.code, e.read()
    except Exception as e: return 0, str(e).encode()
listings = [("JSS1", "jss_1"), ("JSS2", "jss_2"), ("JSS1_TRADES", "j1_trades"), ("JSS2_TRADES", "j2_trades")]
rows = []
for cls, path in listings:
    st, b = get(f"{BASE}/{path}")
    t = b.decode("utf-8", "replace")
    for i, tr in enumerate(re.findall(r"<tr[^>]*>(.*?)</tr>", t, re.S | re.I)):
        cells = re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", tr, re.S | re.I)
        if len(cells) < 3 or "Click to View" not in cells[-1]: continue
        sn = re.sub(r"<[^>]+>", "", cells[0]).strip().rstrip(".")
        name = html.unescape(re.sub(r"<[^>]+>", "", cells[1]).strip())
        m = re.search(r'href="([^"]*)"', cells[-1]); href = m.group(1) if m else ""
        rows.append(dict(listing=cls, listing_page=f"{BASE}/{path}", listing_http=st, sn=sn, subject_label=name, href=href))
fields = ["listing","listing_page","listing_http","sn","subject_label","href","viewer_http","iframe_src","pdf_url","pdf_http","bytes","sha256","pages","cover_text_file","note"]
with open(out + "/LMIS_LISTING_CANDIDATES.csv", "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=fields); w.writeheader()
    for r in rows:
        r.update({k: "" for k in fields if k not in r})
        if not r["href"].startswith("http"):
            r["note"] = "NO_LINK_ON_OFFICIAL_LISTING (href is '#' or empty)"; w.writerow(r); continue
        st, b = get(r["href"]); r["viewer_http"] = st
        m = re.search(r'<iframe[^>]*src="([^"]+)"', b.decode("utf-8", "replace"), re.S)
        if not m: r["note"] = "viewer has no iframe"; w.writerow(r); continue
        r["iframe_src"] = html.unescape(m.group(1)).strip()
        fm = re.search(r"viewer\.html\?file=([^&\s\"]+)", r["iframe_src"])
        if not fm: r["note"] = "iframe src not in expected viewer.html?file= form"; w.writerow(r); continue
        r["pdf_url"] = r["iframe_src"].split("viewer.html")[0] + fm.group(1)
        st, pdf = get(r["pdf_url"]); r["pdf_http"] = st; r["bytes"] = len(pdf)
        if st == 200 and pdf[:4] == b"%PDF":
            r["sha256"] = hashlib.sha256(pdf).hexdigest()
            tag = f"{r['listing']}_{r['sn']}"; p = f"/tmp/{tag}.pdf"; open(p, "wb").write(pdf)
            info = subprocess.run(["pdfinfo", p], capture_output=True, text=True).stdout
            pm = re.search(r"Pages:\s+(\d+)", info); r["pages"] = pm.group(1) if pm else ""
            txt = subprocess.run(["pdftotext", "-f", "1", "-l", "4", "-layout", p, "-"], capture_output=True, text=True).stdout
            cf = f"cover-text/{tag}.txt"; open(out + "/" + cf, "w").write(txt[:6000]); r["cover_text_file"] = cf
            r["note"] = "CANDIDATE_ONLY (not reviewer-confirmed)" if r["pages"] else "pdfinfo failed"
        else: r["note"] = "not a PDF or non-200"
        w.writerow(r)
print("rows:", len(rows))
