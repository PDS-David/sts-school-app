#!/usr/bin/env python3
"""Build NERDC Primary 1 source-material bundles (batch 2) from owner-uploaded PDFs.

Subjects: Basic Science, Physical and Health Education, Christian Religious
Studies, Islamic Studies. Inventory-only helper: reads PDFs and writes JSON in
the `nerdc-topic-source-material-v1` shape. Never touches the database,
importer, approvals or student access rules.

Usage: build_p1_owner_upload_bundles_batch2.py <pdf-dir> <out-dir>
Fail-closed: PDF SHA-256 and page count must match the pinned values; every
topic maps to explicit printed page(s) (physical = printed + offset); topic
titles come from the document's own overview/TOC; no term allocation guessed.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata

N = lambda s: unicodedata.normalize("NFC", s)

BS = [
 ("Our Environment", "Exploring Our Environment", [1]),
 ("Our Environment", "Explore other Parts of the Surrounding: Roads", [2]),
 ("Our Environment", "Exploring other parts of the surroundings: Air, soil and water", [3]),
 ("Our Environment", "Colour Identification", [4]),
 ("Our Environment", "Shapes", [5]),
 ("Living and Non-living Matter", "Living Things", [6]),
 ("Living and Non-living Matter", "Non-Living Things", [7]),
 ("Energy", "Energy", [8]),
 ("Science, Technology and Development", "Technology", [9]),
 ("Science, Technology and Development", "Measuring Things", [10]),
 ("Science, Technology and Development", "Simple Machines", [11]),
]
PHE = [
 ("Motor Skills Development", "Moving Our Body Parts 1", [1]),
 ("Motor Skills Development", "Moving Our Body Part 2", [2]),
 ("Athletics", "Running (50-metre dash)", [3]),
 ("Aquatic Sports", "Swimming", [4]),
 ("Games", "Local Games", [5]),
 ("Health and Wellness", "Toilet Hygiene", [6]),
 ("Health and Wellness", "Health and Hygiene", [7]),
 ("Safety and Emergency Preparedness", "First aid", [8]),
 ("Safety and Emergency Preparedness", "Road Signs and Symbols", [9]),
]
CRS = [
 ("God's Goodness", "God the Creator", [1]),
 ("God's Goodness", "God the Giver of Good Things", [2]),
 ("God's Goodness", "God's Gift of His Son", [3]),
 ("God Our Father", "God is Our Father", [4]),
 ("God Our Father", "Things we must do as children of God", [6]),
 ("God Our Father", "Things we must do as children of God (contd.)", [7]),
 ("God Our Father", "Discovering God through Jesus", [8]),
 ("Jesus Our Saviour, Brother and Friend", "Jesus Our Saviour", [9]),
 ("Jesus Our Saviour, Brother and Friend", "Jesus calls Us Brothers, Sisters and Friends", [10]),
 ("Jesus Our Saviour, Brother and Friend", "Jesus Commands Us to Love", [11]),
 ("Jesus Our Saviour, Brother and Friend", "Jesus wants us to obey and keep God's Commandments", [12]),
]
IRS = [
 ("Qur'an and Tajwid", "Arabic Alphabets", [1]),
 ("Qur'an and Tajwid", "Qur'anic Recitation of selected suwar", [2]),
 ("Tauhid", "Iman (Faith)", [3]),
 ("Fiqh", "Purification: al-Wudu' (Ablution)", [4]),
 ("Sirah", "Prophets of Allah (SWT)", [5]),
 ("Tahdhib", "Moral conduct (Obedience to Allah (S.W.T))", [6]),
]

META = {
 "P1_BASIC_SCIENCE": dict(sha="8b74b33aa464eedc40059efb75eef127d6fbed9ed68a2f7cd621f6cb1262a0ef",
   subject="Basic Science", offset=13, pages=25, topics=BS,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — BASIC SCIENCE FOR PRIMARY 1",
   method_extra="body topic pages carry printed footer numbers 1-11 (physical 14-24); the document's TOC (physical 13) numbers them 1,2,3,5,6,7,8,9,10,12,14, which does not match the body, so body footer numbers are used; themes from the overview table (physical 11)",
   incons=[
    "TOC page numbers (1,2,3,5,6,7,8,9,10,12,14) do not match body footer numbers (1-11); body footer numbers used",
    "Air, soil and water (p. 3): Skills list repeats road/traffic-light skills copied from Roads, and the last Evaluation Guide item is cut off ('sign and recite poems about')",
    "Colour Identification (p. 4): Skills list ends with a stray item '5. Creating air current' copied from the Air topic",
    "Page headers for Non-Living Things (p. 7) repeat the Living Things focal competence ('Recognising and naming living things')",
    "Simple Machines (p. 11) header line for the learning outcome and focal competence is truncated/merged ('...to do competence: Using simple machines...')",
    "Energy (p. 8) Knowledge item 1 is truncated ('as exemplified by people doing some')",
    "Document specifies no term/week allocation"]),
 "P1_PHYSICAL_HEALTH_EDUCATION": dict(sha="7d8279146d054418a28e227d07c95a7176c1331a08cba66a92c182521f77761b",
   subject="Physical and Health Education", offset=11, pages=21, topics=PHE,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — PHYSICAL AND HEALTH EDUCATION FOR PRIMARY 1",
   method_extra="body topic pages carry printed footer numbers 1-8 (physical 12-19); the Road Signs and Symbols page (physical 20) has no printed number and is taken as printed 9; the overview table (physical 11) lists the nine topics and themes; printed N = physical N+11",
   incons=[
    "Physical pages 4-9 (roman numerals iii-viii: foreword and preface) have no text layer in the PDF; they are page images or blank. They are standard NERDC front matter, not curriculum content",
    "Road Signs and Symbols (physical 20) has no printed page number and its footer lacks one",
    "Moving Our Body Part 2: Key Competencies refer to throwing, catching, kicking and striking, which are not in its Knowledge list (sitting, standing, walking, bending, running, jumping, stepping, hopping)",
    "Moving Our Body Parts 1 objective 2 and several learning activities ask pupils to search Google for video clips (a teacher/ICT activity, not a performance outcome)",
    "Local Games has a single performance objective",
    "Swimming requires a pool, lifeguards and floaters; Basic steps list 'face float' and 'turtle float' only",
    "Traffic light colours are given as red = stop, orange = ready, green = go (as printed)",
    "Overview table title for topic 1 is 'Moving Our Body Parts 1' but topic 2 is 'Moving Our Body Part 2' (singular); both kept as printed",
    "Page footers read 'Physical and Health Education Primary 1-3'",
    "Document specifies no term/week allocation"]),
 "P1_CRS": dict(sha="c2e7cd753e86a204fbc83db5fc551c5d9654a17808025ec102302d0be5e626a2",
   subject="Christian Religious Studies", offset=12, pages=24, topics=CRS,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — CHRISTIAN RELIGIOUS STUDIES PRIMARY 1",
   method_extra="body topic pages carry printed footer numbers 1,2,3,4,6,7,8,9,10,11,12 (physical 13-23; footer number 5 is skipped); the overview table (physical 11) lists 11 topics in 3 themes; physical page = 12+N for N<=4 and 11+N for N>=6 (footer 5 is skipped)",
   incons=[
    "Printed footer numbering skips 5 (4 then 6); 11 topic pages carry footers 1,2,3,4,6,...,12",
    "TOC (physical 12) omits 'God the Creator' and lists 'God the Giver of Good Things' at p. 1, then lists 'God's Gift of His Son' at both p. 2 and p. 3; the body and overview table have 11 distinct topics",
    "God's Gift of His Son: header focal competence ('Forgiving their peers and those who offend or hurt them') does not match the content (the Nativity); recorded as printed",
    "Things we must do as children of God (contd.): objectives 3 and 4 both concern personal devotion; 'quite time' is a misspelling of 'quiet time' in the source",
    "Discovering God through Jesus: header learning outcome ('Appreciate our relationship with God and fellow human beings') differs from the overview table ('Recognise our relationship with God')",
    "Biblical references are given as printed, including inconsistencies such as 'Matt.1-22-23' and 'Matt. 1:8-25'",
    "Document specifies no term/week allocation"]),
 "P1_ISLAMIC_STUDIES": dict(sha="fee8a091d21fccd9386b6da1224af07e7aa6a3939dd6145b92fdebadfbe3cec0",
   subject="Islamic Studies", offset=12, pages=19, topics=IRS,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — ISLAMIC STUDIES FOR PRIMARY 1",
   method_extra="body topic pages carry printed footer numbers 1-6 (physical 13-18); the TOC (physical 12) and overview table (physical 11) list six topics in five themes; printed N = physical N+12",
   incons=[
    "The Arabic text layer is stored in logical/visual mixed order; Arabic strings are preserved as extracted and may be reversed or have lost shaping. The PDF is the authority for all Arabic text",
    "Arabic Alphabets (p. 1): the text layer shows ذ twice and no د; NOT confirmed visually (low-resolution render inconclusive), verify against the PDF",
    "Qur'anic Recitation: the header learning outcome reads 'Recite the Arabic Alphabet' although the topic is recitation of four suwar",
    "Qur'anic Recitation: Surat al-Falaq is printed '2)' in the TOC",
    "Iman (Faith): performance objectives and the Evaluation Guide differ: objective 4 asks pupils to memorise all 33 names, the evaluation guide asks for at least 20",
    "Iman (Faith): the text layer lists 35 names (including 'Allah' and 'al-Ghafur') although 33 are stated; NOT confirmed visually",
    "Prophets of Allah: objective 2 says five prophets (Muhammad, Adam, Hud, Salih, Lut) while the Evaluation Guide asks for three",
    "Tahdhib: header learning outcome 'Explain the core teachings and principles of Islam' differs from the overview table ('Explain the moral teachings and principles of Islam')",
    "Several suwar names are transliterated inconsistently ('Fatih' in the TOC, 'Fatiha' in the body)",
    "Document specifies no term/week allocation"]),
}

def run(*a):
    return subprocess.run(a, capture_output=True, text=True, check=True).stdout

def page_text(pdf, n):
    return N(run("pdftotext", "-layout", "-f", str(n), "-l", str(n), pdf, "-"))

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
        off = meta["offset"]
        topics = []
        for seq, (theme, topic, printed) in enumerate(meta["topics"], 1):
            if sid == "P1_CRS":
                phys = [12 + p if p <= 4 else 11 + p for p in printed]
            else:
                phys = [p + off for p in printed]
            text = "\n".join(page_text(pdf, p) for p in phys)
            if not text.strip():
                raise SystemExit(f"FAIL-CLOSED: empty page text for {sid} topic {seq}")
            m = re.search(r"Learning\s+[Oo]utcome:\s*(.+)", text)
            body_theme = None
            mt = re.search(r"Theme:\s*([^\n]+)", text)
            if mt:
                body_theme = re.sub(r"\s{2,}.*$", "", mt.group(1)).strip()
            rec = dict(
                **{"class": "Primary 1"}, subject=meta["subject"], toc_sequence=seq,
                theme=theme, topic=topic,
                official_page=",".join(str(p) for p in printed),
                pdf_physical_page=phys[0] if len(phys) == 1 else phys,
                pdf_learning_outcome=(re.sub(r"\s{2,}.*$", "", m.group(1)).strip() if m else "NOT_FOUND_ON_PAGE"),
                term_allocation="NOT_SPECIFIED",
                source_material=text,
            )
            norm = lambda x: x.replace("\u2019", "'").rstrip(".").strip()
            if body_theme and norm(body_theme) != norm(theme):
                rec["body_header_theme"] = body_theme
            topics.append(rec)
        bundle = dict(
            schema_version="nerdc-topic-source-material-v1", source_id=sid,
            **{"class": "Primary 1"}, subject=meta["subject"],
            source_title=meta["title"], edition="September 2025",
            source_url="OWNER_UPLOADED_2026-12-19 (original portal file number not stated)",
            binary_sha256=meta["sha"], binary_bytes=os.path.getsize(pdf), pdf_pages=pages,
            extraction_method="pdftotext -layout per physical page, NFC-normalised; " + meta["method_extra"] + "; no term allocation guessed",
            topic_count=len(topics), known_source_inconsistencies=meta["incons"], topics=topics,
        )
        with open(os.path.join(out_dir, sid + ".json"), "w", encoding="utf-8") as f:
            json.dump(bundle, f, ensure_ascii=False, indent=1)
            f.write("\n")
        audit[sid] = dict(topics=len(topics), bytes=bundle["binary_bytes"], sha256=meta["sha"],
                          missing_outcome=[t["topic"] for t in topics if t["pdf_learning_outcome"] == "NOT_FOUND_ON_PAGE"],
                          body_theme_differs=[t["topic"] for t in topics if "body_header_theme" in t])
        print(sid, len(topics), "topics; outcomes missing:", audit[sid]["missing_outcome"], "| theme differs:", audit[sid]["body_theme_differs"])
    json.dump(audit, open(os.path.join(out_dir, "_build_audit_batch2.json"), "w"), indent=1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
