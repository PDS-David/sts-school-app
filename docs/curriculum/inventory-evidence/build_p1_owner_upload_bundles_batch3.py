#!/usr/bin/env python3
"""Build NERDC Primary 1 source-material bundles (batch 3) from owner-uploaded PDFs.

Subjects: Arabic Language, Cultural and Creative Arts, Social and Citizenship
Studies, Nigerian History. Inventory-only helper: reads PDFs and writes JSON in
the `nerdc-topic-source-material-v1` shape. Never touches the database,
importer, approvals or student access rules.

Usage: build_p1_owner_upload_bundles_batch3.py <pdf-dir> <out-dir>
Fail-closed: PDF SHA-256 and page count must match the pinned values; each
topic maps to explicit printed page(s) (physical = printed + 12 for all four);
the footer number of every mapped page is checked against the printed number;
titles come from the document's own table of contents; no term allocation guessed.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata

N = lambda s: unicodedata.normalize("NFC", s)
BIDI = re.compile("[\u202a-\u202e\u200e\u200f]")

AR = [
 ("\u0627\u0644\u0646\u0637\u0642", "\u0627\u0644\u0646\u0637\u0642 \u0628\u0627\u0644\u0623\u0635\u0648\u0627\u062a \u0627\u0644\u0639\u0631\u0628\u064a\u0629", [1, 2], "\u0627\u0644\u0623\u0635\u0648\u0627\u062a \u0627\u0644\u0639\u0631\u0628\u064a\u0629", "Pronouncing Arabic sounds"),
 ("\u0627\u0644\u0646\u0637\u0642", "\u0627\u0644\u0623\u0639\u062f\u0627\u062f \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0639\u0631\u0628\u064a\u0629 \u0645\u0646 \u0661 - \u0665.", [3], "\u0627\u0644\u062d\u0631\u0648\u0641 \u0648\u0627\u0644\u0623\u0639\u062f\u0627\u062f \u0627\u0644\u0639\u0631\u0628\u064a\u0629", "Arabic numbers"),
 ("\u0627\u0644\u0646\u0637\u0642", "\u0627\u0644\u062d\u0631\u0643\u0627\u062a \u0627\u0644\u0639\u0631\u0628\u064a\u0629", [4, 5], "\u0627\u0644\u062d\u0631\u0643\u0627\u062a \u0627\u0644\u0639\u0631\u0628\u064a\u0629", "Arabic vowel marks"),
 ("\u0627\u0644\u062a\u0639\u0628\u064a\u0631", "\u0627\u0644\u062a\u062d\u0627\u064a\u0627 \u0648\u0637\u0644\u0628 \u0627\u0644\u0627\u0633\u062a\u0626\u0630\u0627\u0646 \u0648\u0627\u0644\u062a\u0633\u0627\u0645\u062d", [6, 7], "\u0627\u0644\u062a\u062d\u0627\u064a\u0627 \u0648\u0627\u0644\u0627\u0633\u062a\u0626\u0630\u0627\u0646 \u0648\u0627\u0644\u062a\u0633\u0627\u0645\u062d", "Greetings, permission, tolerance"),
 ("\u0627\u0644\u062a\u0639\u0628\u064a\u0631", "\u0627\u0644\u0623\u062d\u062c\u0627\u0645 \u0648\u0627\u0644\u0623\u0634\u0643\u0627\u0644 \u0648\u0627\u0644\u0623\u0644\u0648\u0627\u0646 \u0648\u0623\u064a\u0627\u0645 \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0648\u0623\u0634\u0647\u0631 \u0627\u0644\u0633\u0646\u0629", [8, 9], "\u0627\u0644\u0642\u0631\u0627\u0621\u0629", "Sizes, shapes, colours, days, months"),
]
CCA = [
 ("Arts and Crafts", "Arts", [1]), ("Arts and Crafts", "Scribbling and Drawing", [2]),
 ("Arts and Crafts", "Letters and Numbers", [3]), ("Arts and Crafts", "Colours", [4]),
 ("Arts and Crafts", "Crafts", [5]), ("Arts and Crafts", "Decorative Artwork", [6]),
 ("Arts and Crafts", "Paper Crafts", [7]), ("Arts and Crafts", "Lines", [8]),
 ("Arts and Crafts", "Shapes and Texture", [9]), ("Arts and Crafts", "Art Materials and Tools", [10]),
 ("Culture and Tradition", "Culture", [11]), ("Culture and Tradition", "Ceremonies in Nigeria", [12]),
 ("Culture and Tradition", "Body Beautification", [13]),
 ("Performing Arts and Entertainment", "Cultural Rhymes", [14]),
 ("Performing Arts and Entertainment", "Folktales", [15]),
 ("Performing Arts and Entertainment", "Songs", [16]),
]
SCS = [
 ("Civic Responsibilities and Social Justice", "Leadership", [1]),
 ("Civic Responsibilities and Social Justice", "Leadership at Home", [2]),
 ("Civic Responsibilities and Social Justice", "Community Mobilization", [3]),
 ("Civic Responsibilities and Social Justice", "Civic Responsibilities", [4]),
 ("Civic Responsibilities and Social Justice", "National Identity and Symbols", [5]),
 ("Culture and Identity", "People, places and objects to respect", [6]),
 ("Culture and Identity", "Marriage", [7]),
 ("Culture and Identity", "Responsible parenting", [8]),
 ("Culture and Identity", "Roles of Members of the Family", [9]),
 ("Culture and Identity", "Culture", [10]),
 ("Culture and Identity", "Introduction to Nigeria", [11]),
 ("Culture and Identity", "Attitudes and Values", [12]),
 ("Life Skills for Social and Healthy Living", "Finding Help in Danger", [13]),
 ("Environment and Sustainability", "Secure Environment", [14]),
 ("Environment and Sustainability", "Climate change and the environment", [15]),
 ("Environment and Sustainability", "Local wildlife and conservation", [16]),
 ("Digital Economy and Financial Literacy", "Money", [17]),
]
HIS = [
 ("Concept of History", "Meaning and Importance of History", [1]),
 ("Origins and Peopling", "Peoples and Places in the Community", [2]),
 ("Heroes and Heroines in Nigeria", "Heroes and Heroines in the Community", [3]),
 ("Political Developments", "Traditional Rulers", [4]),
 ("Political Developments", "Traditional title Holders", [5]),
 ("Political Developments", "The Local Government Chairperson", [6]),
]

META = {
 "P1_ARABIC": dict(sha="71ffda7cedb4ee1e171d9dbd5e37f847ef2c6db80eda4aa2c7d728a732ca158a", subject="Arabic Language (Optional)",
   pages=22, lang="ar", topics=AR, outcome=r"\u0646\u062a\u0627\u0626\u062c \u0627\u0644\u062a\u0639\u0644\u0645[^:]*:\s*(.+)",
   title="NEW REVISED BASIC EDUCATION CURRICULUM — ARABIC LANGUAGE PRIMARY 1",
   source_url="OWNER_UPLOADED_2026-12-19 (original portal file number not stated)",
   method_extra="TOC (physical 12) read from the rendered page image: five topics in two themes (النطق 3, التعبير 2); topics 1, 3, 4 and 5 span two physical pages (printed 1-2, 4-5, 6-7, 8-9); printed N = physical N+12; titles are the TOC strings as typed, while source_material is the PDF text layer, which has Arabic ligature/ordering artefacts (e.g. 'ابألصوات' for 'بالأصوات') and is NOT reliable for wording",
   incons=[
    "The PDF text layer garbles Arabic (lam-alef ligature order, presentation forms, bidi control marks); source_material is preserved as extracted and the PDF image is the authority for all Arabic wording",
    "Topic 2 title (TOC and body cell): 'الأعداد بالأرقام العربية من ١ - ٥.' carries a stray full stop, while the Knowledge cell lists the numerals ١ ٢ ٣ ٤ ٥ ... ٥٠, so the range is 1-5 in the title and up to 50 in the content",
    "TOC themes (النطق, التعبير) differ from the 'المحور' (axis) printed on each body page: الأصوات العربية, الحروف والأعداد العربية, الحركات العربية, التحايا والاستئذان والتسامح, القراءة; recorded per topic as body_header_theme",
    "Topic 5 (sizes, shapes, colours, days of the week, months of the year) is headed 'القراءة' (reading) in the body although the TOC places it under التعبير (expression)",
    "Document specifies no term/week allocation",
    "Pages 1-2 (cover, 1-2 characters of text), 3-4 (title/NERDC address pages) and 22 (back cover) have little text; pages 14, 17, 19 and 21 are continuation pages of tables with 200-630 characters"]),
 "P1_CCA": dict(sha="14401149d1dd2249f1e443d40d771be2bf99dd83ce7536163311cfc2cc0bbe3b", subject="Cultural & Creative Arts (CCA)",
   pages=29, lang="en", topics=CCA, outcome=r"Learning [Oo]utcome:\s*(.+)",
   title="NEW REVISED BASIC EDUCATION CURRICULUM — CULTURAL AND CREATIVE ARTS FOR PRIMARY 1",
   source_url="https://lmis.nerdcportals.com.ng/pry_1/necurrdc/12.pdf (byte-identical to the owner upload; SHA-256 also recorded in NERDC_OFFICIAL_PDF_FINGERPRINTS.csv as P1_CCA)",
   method_extra="TOC at physical 12 lists 16 topics in 3 themes; body topic pages carry printed footer numbers 1-16 (physical 13-28); printed N = physical N+12",
   incons=[
    "Learning outcome wording varies in spelling and punctuation across pages (e.g. 'cultura l ceremonies', 'Draw simple objects and Play with colours')",
    "Songs (p. 16): the Focal competence line is a sentence ('This topic is aimed at equipping pupils with skills to sing songs...') rather than a competence statement",
    "TOC prints 'Forward' for Foreword and 'Ar ts and Crafts' with a stray space",
    "Learning outcome for Cultural Rhymes, Folktales and Songs reads 'Recite rhymes and state/enumerate the moral lesson(s) derived from folktales' even for the Songs topic",
    "The earlier register note for the CCA TOC says 15 rows; the TOC has 16 topics (the earlier CSV NERDC_PRIMARY1_CCA_TOC.csv also lists 16)",
    "Document specifies no term/week allocation"]),
 "P1_SOCIAL_CITIZENSHIP_STUDIES": dict(sha="b6cee0bd4336dc1ecf3b08ab6cc69264405266d1bfe81a986c82b04ade73b6c2", subject="Social and Citizenship Studies",
   pages=30, lang="en", topics=SCS, outcome=r"Learning [Oo]utcome:\s*(.+)",
   title="NEW REVISED BASIC EDUCATION CURRICULUM — SOCIAL AND CITIZENSHIP STUDIES PRIMARY 1",
   source_url="OWNER_UPLOADED_2026-12-19 (original portal file number not stated; file name misspells 'Studies')",
   method_extra="TOC at physical 12 and overview table at physical 11 list 17 topics in 5 themes; body topic pages carry printed footer numbers 1-17 (physical 13-29); printed N = physical N+12",
   incons=[
    "Body heading for topic 12 reads 'Attitude and Values'; the TOC and overview table read 'Attitudes and Values'",
    "Overview table groups 'Culture' and 'Introduction to Nigeria' under the Culture and Identity theme with one shared learning outcome for all seven topics (people, places and objects to respect ... Attitudes and Values)",
    "Theme heading case varies (e.g. 'THEME:' on the Money page) and 'Learning Outcome' is capitalised inconsistently",
    "Document specifies no term/week allocation"]),
 "P1_NIGERIAN_HISTORY": dict(sha="30e3b44f8a00b98e3916aee219b5c696624f576b7154881b8766346a974920ad", subject="Nigerian History",
   pages=19, lang="en", topics=HIS, outcome=r"Learning [Oo]utcome:\s*(.+)",
   title="NEW REVISED BASIC EDUCATION CURRICULUM — NIGERIAN HISTORY PRIMARY 1",
   source_url="OWNER_UPLOADED_2026-12-19 (original portal file number not stated)",
   method_extra="TOC (physical 12) and overview table (physical 11) list six topics in four themes; body topic pages carry printed footer numbers 1-6 (physical 13-18); printed N = physical N+12",
   incons=[
    "Physical pages 4-9 (roman iii-viii) have no text layer and no raster images: page 4 is the NERDC office address page drawn as vector shapes; pages 5-9 (foreword and preface) were not read page by page",
    "Theme name differs between pages: 'Political Development' (pp. 16, 18) and 'Political Developments' (p. 17, overview table and TOC)",
    "The three Political Developments topics (Traditional Rulers, Traditional title Holders, The Local Government Chairperson) have three different learning outcomes under one theme",
    "Page 14 prints 'Focal Competencyy' (typo) and p. 15 'selfless' with a ligature glyph; preserved as extracted",
    "Overview table cell for the last topic is truncated in the text layer ('The Local Government Chairp...'); the TOC and body give 'The Local Government Chairperson'",
    "Page 19 is the back cover (no text layer)",
    "Document specifies no term/week allocation"]),
}

def run(*a):
    return subprocess.run(a, capture_output=True, text=True, check=True).stdout

def page_text(pdf, n):
    return N(run("pdftotext", "-layout", "-f", str(n), "-l", str(n), pdf, "-"))

def footer_number(text):
    t = BIDI.sub("", text).strip()
    m = re.search(r"(\d{1,2})\s*$", t)
    return int(m.group(1)) if m else None

def main(pdf_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    found = {}
    for fn in sorted(os.listdir(pdf_dir)):
        if fn.lower().endswith(".pdf"):
            p = os.path.join(pdf_dir, fn)
            found[hashlib.sha256(open(p, "rb").read()).hexdigest()] = p
    audit = {}
    for sid, meta in META.items():
        if meta["sha"] not in found:
            raise SystemExit(f"FAIL-CLOSED: {sid} PDF with sha {meta['sha']} not found")
        pdf = found[meta["sha"]]
        pages = int(re.search(r"Pages:\s+(\d+)", run("pdfinfo", pdf)).group(1))
        if pages != meta["pages"]:
            raise SystemExit(f"FAIL-CLOSED: {sid} has {pages} pages, expected {meta['pages']}")
        topics, footer_mismatch = [], []
        for seq, tup in enumerate(meta["topics"], 1):
            if sid == "P1_ARABIC":
                theme, topic, printed, body_theme_ar, gloss = tup
            else:
                theme, topic, printed = tup
                body_theme_ar = gloss = None
            phys = [p + 12 for p in printed]
            texts = [page_text(pdf, p) for p in phys]
            for p, pr, tx in zip(phys, printed, texts):
                fn_ = footer_number(tx)
                if fn_ != pr:
                    footer_mismatch.append((topic, p, pr, fn_))
            text = "\n".join(texts)
            if not text.strip():
                raise SystemExit(f"FAIL-CLOSED: empty page text for {sid} topic {seq}")
            m = re.search(meta["outcome"], text)
            outcome = BIDI.sub("", re.sub(r"\s{2,}.*$", "", m.group(1))).strip() if m else "NOT_FOUND_ON_PAGE"
            rec = {"class": "Primary 1", "subject": meta["subject"], "toc_sequence": seq,
                   "theme": theme, "topic": topic,
                   "official_page": ",".join(str(p) for p in printed),
                   "pdf_physical_page": phys[0] if len(phys) == 1 else phys,
                   "pdf_learning_outcome": outcome, "term_allocation": "NOT_SPECIFIED",
                   "source_material": text}
            if gloss:
                rec["topic_gloss_en"] = gloss
            if body_theme_ar:
                rec["body_header_theme"] = body_theme_ar
            else:
                mt = re.search(r"(?i)Theme:\s*([^\n]+)", text)
                if mt:
                    bt = re.sub(r"\s{2,}.*$", "", mt.group(1)).strip()
                    norm = lambda x: x.replace("\u2019", "'").rstrip(".").strip().lower()
                    if norm(bt) != norm(theme):
                        rec["body_header_theme"] = bt
            topics.append(rec)
        if footer_mismatch:
            raise SystemExit(f"FAIL-CLOSED: footer/printed mismatch in {sid}: {footer_mismatch}")
        bundle = {"schema_version": "nerdc-topic-source-material-v1", "source_id": sid,
                  "class": "Primary 1", "subject": meta["subject"], "source_title": meta["title"],
                  "edition": "September 2025", "source_url": meta["source_url"],
                  "binary_sha256": meta["sha"], "binary_bytes": os.path.getsize(pdf), "pdf_pages": pages,
                  "extraction_method": "pdftotext -layout per physical page, NFC-normalised; " + meta["method_extra"] + "; every mapped page's footer number was checked against its printed number; no term allocation guessed",
                  "topic_count": len(topics), "known_source_inconsistencies": meta["incons"], "topics": topics}
        fname = sid + ("_PAGEMAP" if sid == "P1_CCA" else "") + ".json"  # never overwrite the existing canonical P1_CCA.json
        with open(os.path.join(out_dir, fname), "w", encoding="utf-8") as f:
            json.dump(bundle, f, ensure_ascii=False, indent=1); f.write("\n")
        audit[sid] = dict(topics=len(topics), bytes=bundle["binary_bytes"], sha256=meta["sha"], footers_verified=True,
                          missing_outcome=[t["topic"] for t in topics if t["pdf_learning_outcome"] == "NOT_FOUND_ON_PAGE"],
                          body_theme_differs=[t["topic"] for t in topics if "body_header_theme" in t])
        print(sid, len(topics), "topics | outcomes missing:", audit[sid]["missing_outcome"], "| theme differs:", len(audit[sid]["body_theme_differs"]))
    json.dump(audit, open(os.path.join(out_dir, "_build_audit_batch3.json"), "w"), indent=1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
