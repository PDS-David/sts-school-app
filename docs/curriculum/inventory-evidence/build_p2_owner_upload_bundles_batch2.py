#!/usr/bin/env python3
"""Build NERDC Primary 2 source-material bundles (batch 2) from owner-uploaded PDFs.

Subjects: Nigerian History, Islamic Studies, Christian Religious Studies,
Physical & Health Education, Basic Science.  Inventory-only helper (same
contract as build_p2_owner_upload_bundles.py): never touches the database,
importer, approvals or student access rules.

Usage: build_p2_owner_upload_bundles_batch2.py <pdf-dir> <out-dir>

Fail-closed: SHA-256 and page count must match the pinned values; every page in
a topic's span must carry the printed footer number it is mapped to
(physical = printed + OFFSET); no term allocation is guessed.
A span is (first_printed_page, last_printed_page).
"""
import hashlib, json, os, re, subprocess, sys, unicodedata
N = lambda s: unicodedata.normalize("NFC", s)

PDFS = {
 "P2_NIGERIAN_HISTORY": dict(sha="4f748d83467637be60c9cefa99b498f71f08ecb27bb95bc4b4869033d9ef8d11", pages=19),
 "P2_ISLAMIC_STUDIES":  dict(sha="27b1353c9726cd70f1f24ba6dddad6e2b7627afd364bbed893eac98a8142759c", pages=21),
 "P2_CRS":              dict(sha="5eb92dce6301b13d7f6d70cf80d2e2e2784357e5783733ad2da476a5f8f8efa2", pages=38),
 "P2_PHE":              dict(sha="339943bd9bac6c1675e91011b76b250d673292a6a34f3d7ea8071953f1fdebac", pages=27),
 "P2_BASIC_SCIENCE":    dict(sha="88f3c2eaa8adf7657325ae0d1d90dae7258c303d50cf7eeb7aaa774baac6922c", pages=30),
}

# (theme, title, (first_printed, last_printed), toc_title_if_different)
HISTORY = [
 ("Origins and Peopling","Indigenous People of the State",(1,1),None),
 ("Origins and Peopling","Nigerian Peoples",(2,2),None),
 ("Geography and Environment","Major Towns in the State",(3,3),None),
 ("Political Developments in Nigeria","Heroes and Heroines in the State 1",(4,4),"Early Heroes and Heroines in Nigeria 1 (TOC) / Heroes and Heroines in the State (TOC p.5)"),
 ("Political Developments in Nigeria","History of the State",(5,5),None),
 ("Political Developments in Nigeria","Major Traditional Rulers in the State",(6,6),None),
]
ISLAMIC = [
 ("Qur’an and Tajwid","Arabic Vowels",(1,1),None),
 ("Qur’an and Tajwid","Joining two or three Arabic letters to form words",(2,2),None),
 ("Qur’an and Tajwid","Quranic Recitation (Suratain Lahab and Kafirun)",(3,3),None),
 ("Tauhid","The Beautiful Names and Attributes of Allah (SWT) No 34-66",(4,4),None),
 ("Fiqh","Salat",(5,5),None),
 ("Sirah","Biography of Prophet Muhammad (S.A.W.) from his birth to his marriage to Khadijah (R.A).",(6,6),None),
 ("Tahdhib","Virtuous Conducts in Islam",(7,7),None),
]
T1,T2,T3 = "Talking to God Through Jesus Christ","The Life of Jesus Christ","The Story of Salvation"
CRS = [
 (T1,"Jesus the Man of Prayer",(1,2),None),(T1,"Jesus’ Teachings on Prayer",(3,3),None),(T1,"Types of Prayer",(4,5),None),
 (T1,"Forms of Prayer",(6,6),None),(T1,"Prayer Positions",(7,7),None),(T1,"The Power of Prayer",(8,9),None),
 (T2,"The Early Life of Jesus",(10,11),None),(T2,"Jesus' Preparation for His Ministry",(12,13),None),
 (T2,"The Power of Jesus Christ",(14,14),None),
 (T2,"The power of Jesus Christ over evil spirits, diseases and death",(15,16),None),
 (T2,"The power of Jesus Christ to forgive sin",(17,17),None),(T2,"Jesus' Teaching on the Kingdom of God",(18,18),None),
 (T2,"Jesus' Teaching on preparation for the Kingdom",(19,19),None),
 (T3,"The Fall of Man",(20,20),None),(T3,"God’s Plan for Salvation: Abraham",(21,21),None),
 (T3,"God’s Plan for Salvation: Jacob",(22,22),None),(T3,"God’s Plan for Salvation: Joseph",(23,23),None),
 (T3,"God’s Plan for Salvation: Moses",(24,24),None),
]
M,AT,TS,AQ,HW,SE = "Motor Skills Development","Athletics","Team Sports","Aquatic Sports","Health and Wellness","Safety and Emergency Preparedness"
PHE = [
 (M,"Fundamental movements",(1,1),None),(M,"Gymnastics",(2,2),None),(AT,"Running (75metre dash)",(3,3),None),
 (AT,"Long Jump",(4,4),None),(TS,"Basketball",(5,5),None),(TS,"Handball",(6,6),None),(AQ,"Swimming",(7,7),None),
 (HW,"Health intelligence",(8,8),None),(SE,"First Aid",(9,9),None),(SE,"Safety habits at school and home",(10,10),None),
 (SE,"Common pre-hospital health emergencies",(11,11),None),
 (SE,"Communication response to pre-hospital health emergencies",(12,12),None),(SE,"Nutrition for growing mind",(13,13),None),
]
OE,LN,EN,ST = "Our Environment","Living and Non-living Matter","Energy","Science, Technology and Development"
BSC = [
 (OE,"Exploring your Environment: The senses I",(1,2),None),(OE,"Exploring your Environment: The senses II",(3,3),None),
 (OE,"Exploring other parts of the surroundings: Air, soil and water I",(4,5),None),
 (OE,"Exploring other parts of the surroundings: Air, soil and water II",(6,6),None),
 (OE,"Measurement of Length and Mass",(7,7),None),(OE,"Measurement of Time",(8,8),None),(OE,"Colours",(9,10),None),
 (LN,"Plants",(11,12),None),(LN,"Animals",(13,13),None),(EN,"Forms of Energy: Sound",(14,15),None),
 (ST,"Simple Technology",(16,16),None),(ST,"Developed Technology",(17,17),None),
]

THEME_RE = r"(?:Theme|THEME)\s*:\s*([^\n]*)"
META = {
 "P2_NIGERIAN_HISTORY": dict(subject="Nigerian History", offset=12, topics=HISTORY, outcome=r"Learning Outcomes?:\s*(.+)", focal=r"Focal [Cc]ompetence:\s*(.+)",
   title="NIGERIAN HISTORY CURRICULUM PRIMARY 2 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical page 12 (printed xi); printed N = physical N+12; titles taken from the body pages",
   incons=["The table of contents lists 7 topics but the body has 6 topic pages (printed 1-6). The TOC entry 'Early Heroes and Heroines in Nigeria 1' (TOC p. 4) has no body page; the body topic on printed p. 4 is titled 'Heroes and Heroines in the State 1', which looks like the TOC's 'Heroes and Heroines in the State' (TOC p. 5)",
           "From the fourth entry on, the TOC page numbers are one higher than the body footer numbers (TOC: History of the State 6, Major Traditional Rulers 7; body: 5 and 6)",
           "Theme names vary: TOC 'Political Developments in Nigeria'; body headers read 'Political Developments in Nigeria' (p. 4), 'Political Development' (p. 5), 'Political Development in Nigeria' (p. 6)",
           "The learning-outcome label alternates between 'Learning Outcome' and 'Learning Outcomes'",
           "Physical page 19 is the back cover (a small image and the number 7)",
           "Document specifies no term/week allocation"]),
 "P2_ISLAMIC_STUDIES": dict(subject="Islamic Studies (IRK)", offset=13, topics=ISLAMIC, outcome=r"Learning outcome:\s*(.+)", focal=r"Focal competence:\s*(.+)",
   title="ISLAMIC STUDIES CURRICULUM PRIMARY 2 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical page 13 (printed xii); one body page per topic; printed N = physical N+13",
   incons=["Arabic script (the surah names in the Quranic Recitation topic, and any Arabic letters/charts) is embedded in the PDF; the text layer may reverse or drop it, so the PDF is the authority for Arabic content",
           "The TOC header spells 'Forward' for 'Foreword'",
           "Themes use the spellings Fiqh, Sirah, Tahdhib in both TOC and body",
           "Document specifies no term/week allocation"]),
 "P2_CRS": dict(subject="Christian Religious Studies", offset=13, topics=CRS, outcome=r"Learning outcome:\s*(.+)", focal=r"Focal competence:\s*(.+)",
   title="CHRISTIAN RELIGIOUS STUDIES PRIMARY 2 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical pages 12-13 (printed xi-x order as printed); topics start on the TOC page and run to the page before the next topic; printed N = physical N+13; overflow pages (tail of a table with no header) are appended to their topic",
   incons=["Table cells overflow onto the next page for several topics (physical 15, 18, 22, 24, 26, 29); the overflow text is kept with the topic that started on the previous page",
           "The TOC lists the theme as 'Story of Salvation' on its first page and the body headers read 'The Story of Salvation' on some pages and 'Story of Salvation' on others",
           "The learning outcome wording varies slightly across pages ('a strong spiritual foundation' vs 'strong spiritual foundation')",
           "Document specifies no term/week allocation"]),
 "P2_PHE": dict(subject="Physical & Health Education", offset=13, topics=PHE, outcome=r"Learning outcome:\s*(.+)", focal=r"Focal [Cc]ompet\w+:\s*(.+)",
   title="PHYSICAL AND HEALTH EDUCATION PRIMARY 2 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical page 13 (printed xii); one body page per topic; printed N = physical N+13; themes taken from body headers",
   incons=["The TOC layout places 'Health intelligence' under Aquatic Sports and 'Nutrition for growing mind' under Safety and Emergency Preparedness; the body header for printed 8 reads 'Health and wellness'; the body headers are used",
           "Pairs of consecutive topics share one learning outcome (Running and Long Jump; Basketball and Handball)",
           "Theme headers vary in case/wording across pages ('Athletic' vs 'Athletics', 'Team sports' vs 'Team Sports', 'Motor skills development')",
           "Document specifies no term/week allocation"]),
 "P2_BASIC_SCIENCE": dict(subject="Basic Science", offset=12, topics=BSC, outcome=r"Learning [Oo]utcome:\s*(.+)", focal=r"Focal [Cc]ompetence:\s*(.+)",
   title="BASIC SCIENCE PRIMARY 2 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical page 12 (printed xi); topic spans taken from the TOC start pages (a topic runs to the page before the next one); printed N = physical N+12; continuation pages (no header) are appended to their topic",
   incons=["Seven topics run over two pages and the continuation pages carry no theme/outcome header (physical 14, 17, 22, 24, 27)",
           "The learning outcome is repeated word-for-word across several consecutive topics (e.g. 'Describe the characteristic properties of things around them')",
           "The theme line on the Plants page (printed 11) is empty in the text layer; the theme is taken from the TOC",
           "Physical page 30 is the back cover",
           "Document specifies no term/week allocation"]),
}

def run(*a): return subprocess.run(a, capture_output=True, text=True, check=True).stdout
def page_text(pdf, n): return N(run("pdftotext","-layout","-f",str(n),"-l",str(n),pdf,"-"))

def main(pdf_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    found = {}
    for fn in sorted(os.listdir(pdf_dir)):
        if fn.lower().endswith(".pdf"):
            p = os.path.join(pdf_dir, fn); found[hashlib.sha256(open(p,"rb").read()).hexdigest()] = p
    audit = {}
    for sid, meta in META.items():
        sha = PDFS[sid]["sha"]
        if sha not in found: raise SystemExit(f"FAIL-CLOSED: {sid} PDF with sha {sha} not found")
        pdf = found[sha]
        pages = int(re.search(r"Pages:\s+(\d+)", run("pdfinfo", pdf)).group(1))
        if pages != PDFS[sid]["pages"]: raise SystemExit(f"FAIL-CLOSED: {sid} has {pages} pages")
        off = meta["offset"]; topics = []; warn = []
        for seq, (theme, topic, (a, b), toc_note) in enumerate(meta["topics"], 1):
            phys = list(range(a+off, b+off+1)); texts = []
            for pr, ph in zip(range(a, b+1), phys):
                t = page_text(pdf, ph)
                ls = [l.strip() for l in t.splitlines() if l.strip()]
                if not ls or re.sub(r"\D","",ls[-1]) != str(pr): raise SystemExit(f"FAIL-CLOSED: footer mismatch {sid} topic {seq} printed {pr}: {ls[-1:] }")
                texts.append(t)
            text = "\n".join(texts); first = texts[0]
            if topic.split()[0].casefold().replace("’","'") not in first.casefold().replace("’","'"):
                warn.append(f"topic {seq}: first word of title not on start page")
            m = re.search(meta["outcome"], first); f = re.search(meta["focal"], first)
            mt = re.search(THEME_RE, first)
            body_theme = re.sub(r"\s{2,}.*$","",mt.group(1)).strip().rstrip(".") if mt else ""
            rec = {"class":"Primary 2","subject":meta["subject"],"toc_sequence":seq,"theme":theme,"topic":topic,
                   "official_page": f"{a}" if a==b else f"{a}-{b}",
                   "pdf_physical_page": phys[0] if len(phys)==1 else phys,
                   "pdf_learning_outcome": (re.sub(r"\s{2,}.*$","",m.group(1)).strip() if m else "NOT_FOUND_ON_PAGE"),
                   "term_allocation":"NOT_SPECIFIED","source_material":text}
            if f: rec["pdf_focal_competency"] = re.sub(r"\s{2,}.*$","",f.group(1)).strip()
            if toc_note: rec["toc_note"] = toc_note
            if body_theme and body_theme.replace(" ","").casefold() != theme.replace(" ","").casefold(): rec["body_header_theme"] = body_theme
            topics.append(rec)
        bundle = {"schema_version":"nerdc-topic-source-material-v1","source_id":sid,"class":"Primary 2","subject":meta["subject"],
          "source_title":meta["title"],"edition":"September 2025",
          "source_url":"OWNER_UPLOADED_2026-12-19 (original portal file number not stated)",
          "binary_sha256":sha,"binary_bytes":os.path.getsize(pdf),"pdf_pages":pages,
          "extraction_method":"pdftotext -layout per physical page, NFC-normalised; "+meta["method_extra"]+"; no term allocation guessed",
          "topic_count":len(topics),"known_source_inconsistencies":meta["incons"],"topics":topics}
        with open(os.path.join(out_dir,sid+".json"),"w",encoding="utf-8") as fh:
            json.dump(bundle, fh, ensure_ascii=False, indent=1); fh.write("\n")
        themes = {}
        for t in topics: themes[t["theme"]] = themes.get(t["theme"],0)+1
        audit[sid] = dict(topics=len(topics), bytes=bundle["binary_bytes"], sha256=sha, pdf_pages=pages, themes=themes,
                          footer_numbers_match=True, warnings=warn,
                          missing_outcome=[t["topic"] for t in topics if t["pdf_learning_outcome"]=="NOT_FOUND_ON_PAGE"],
                          body_header_theme_differs=[t["topic"] for t in topics if "body_header_theme" in t])
        print(sid, len(topics), themes, "| warn:", warn, "| no-outcome:", audit[sid]["missing_outcome"], "| theme diffs:", audit[sid]["body_header_theme_differs"])
    json.dump(audit, open(os.path.join(out_dir,"_p2_batch2_build_audit.json"),"w"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
