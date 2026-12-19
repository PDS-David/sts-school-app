#!/usr/bin/env python3
"""Build NERDC Primary 2 source-material bundles from owner-uploaded PDFs.

Inventory-only helper (same contract as build_p1_owner_upload_bundles.py).
Reads PDFs, writes JSON bundles in the `nerdc-topic-source-material-v1` shape,
and never touches the database, importer, approvals or student access rules.

Usage: build_p2_owner_upload_bundles.py <pdf-dir> <out-dir>

Fail-closed rules:
  * each PDF's SHA-256 and page count must equal the pinned values below;
  * every topic maps to a physical page = printed page + OFFSET, and the
    printed footer number found on that page must equal the printed page;
  * topic titles come from the document's own table of contents;
  * no term/week allocation is guessed; no text is generated.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata

N = lambda s: unicodedata.normalize("NFC", s)

PDFS = {
 "P2_ENGLISH":     dict(sha="37c154636cfd079b0a10352697e565875e5429ecc52d913e400b30bdc5c6a736", pages=30),
 "P2_MATHEMATICS": dict(sha="f19f2a42729c29d8e200449c70b8fa46822dc3af6c79d63253021a6923ade695", pages=29),
 "P2_YORUBA":      dict(sha="245fe62350872478edc753fc7cdd04a2e4a23871dd894134f39ad592604b1584", pages=33),
 "P2_HAUSA":       dict(sha="21b174e7f06959a6e49a6b90b4f52c263d13db426462ae1ca8ec55f6ac6b2bb3", pages=34),
}

R, LS, GA, W = "Reading", "Listening and Speaking", "Grammatical Accuracy", "Writing"
ENGLISH = [(R,"Fluency"),(R,"Comprehension"),(R,"Reading Comprehension (Informational texts)"),
 (R,"Vocabulary Development"),(R,"Registers"),(LS,"Oral Comprehension"),(LS,"Introducing Individuals"),
 (LS,"Vowel Sound: Aural Discrimination"),(GA,"Introducing Adjectives and Adverbs"),
 (GA,"Use of Regular and Irregular Plurals of nouns"),(GA,"Simple Present and Past Tense of Common Verbs"),
 (GA,"Correct Use of Apostrophe in Possessives"),(GA,"Using the Present and past Continuous Tense"),
 (GA,"Sentence Formation"),(GA,"Punctuation Marks"),(W,"Handwriting")]

NN, BO, AP, MG, ES = "Number and Numeration","Basic Operations","Algebraic Processes","Mensuration and Geometry","Everyday Statistics"
MATH = [(NN,"Whole Numbers 1 - 200"),(NN,"Fractions"),(BO,"Addition"),(BO,"Subtraction"),(BO,"Multiplication"),
 (AP,"Open Sentences"),(MG,"Money"),(MG,"Length"),(MG,"Time"),(MG,"Weight"),(MG,"Capacity"),(MG,"Area"),
 (MG,"Three-Dimensional shape"),(MG,"Two-Dimensional shapes"),(ES,"Data Collection and Presentation")]

IG, AS, ED, GS = "Ìgbáradì fún Ilé-ẹ̀kọ́", "Àṣà", "Èdè", "Gbígbọ́ àti sísọ"
YORUBA = [(IG,"Òfin àti Ìlànà ìṣàkóso ilé-ẹ̀kọ́"),(AS,"Ìkíni"),(ED,"Àwọ̀ àti ṣéépù"),(ED,"Àmì àti àwọ̀"),
 (ED,"Ìtẹ̀síwájú lórí àwọ̀: àwọ̀ sẹ́kọ́ńdírì"),(AS,"Àwọn ọjọ́ inú ọ̀sẹ̀ àti oṣù inú ọdún kan"),
 (ED,"Ìtẹ̀síwájú lórí Àwọ̀: Àwọ̀ gẹ́gẹ́ bí àmì"),(ED,"Sílébù"),(ED,"Ìṣẹ̀dá ọ̀rọ̀ láti ara Sílébù"),
 (ED,"Sílébù – gbólóhùn kékèké"),(GS,"Àyọkà"),(ED,"Gbólóhùn kékèké"),
 (ED,"Ìtẹ̀siwájú lórí gbólóhùn kékèké (Àwòrán yíyà)"),(ED,"Gbólóhùn kékèké (ìsọ̀rọ̀gbèsì)"),
 (ED,"Gbólóhùn kékèké (Àlọ́ onítàn)"),(GS,"Gbígbọ́ àti sísọ èdè"),(GS,"Gbólóhùn àsẹ"),(AS,"Ìmọ́rírí")]

SF, KR, HA = "Shirin Fara Karatu", "Karatu da Rubutu", "Harshe"
HAUSA = [(SF,"Dokokin Makaranta"),(KR,"Ginin Gaɓa Mai Haruffa Biyu da Gaɓa Mai Haruffa Uku"),(KR,"Ginin Kalma"),
 (KR,"Ginin Jumla"),(KR,"Auna Fahimta"),(KR,"Sassauƙan Zane"),(KR,"Sauƙaƙan Jumloli (1)"),(KR,"Tatsuniya"),
 (KR,"Ginin Jumla ta Hanyar Tambaya da Amsa"),(HA,"Sauƙaƙan Jumloli (2)"),
 (HA,"Kalmomi da Jumlolin Godiya da na Ƙarfafawa"),(HA,"Gaisuwa"),(HA,"Ƙidaya"),(HA,"Alamomin Hanya"),
 (HA,"Manyan Launuka da Ƙananan Launuka"),(HA,"Watannin Shekara"),(HA,"Na’urorin Zamani Na Koyon Karatu"),
 (HA,"Sauƙaƙan Jumlolin Umarni"),(HA,"Gabatar da Kai"),(HA,"Mahawara")]

META = {
 "P2_ENGLISH": dict(cls="Primary 2", subject="English Studies", offset=13, topics=ENGLISH,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — ENGLISH STUDIES PRIMARY 2",
   outcome=r"Learning [Oo]utcome:\s*(.+)", focal=r"Focal compet\w+:\s*(.+)",
   method_extra="TOC in the text layer (printed page xii / physical 13); printed N = physical N+13; topic titles from the TOC",
   incons=["Simple Present and Past Tense of Common Verbs (p. 11): the focal competence line repeats the plural topic's wording ('Appropriately using regular and irregular plurals')",
     "Using the Present and past Continuous Tenses (p. 13): learning activities and evaluation guide describe the simple present and past tense of common verbs (copied from p. 11); body title is plural 'Tenses', TOC is 'Tense'",
     "Introducing Individuals (p. 7): focal competence 'Using a wide range of vocabulary in daily communication' is copied from the vocabulary topics",
     "Vocabulary Development (p. 4) and Registers (p. 5) carry the same learning outcome and focal competence",
     "Registers (p. 5): the objective lists school, hospital, farm, market and home registers but the content gives examples for school, hospital, farm and market only",
     "Reading Comprehension (Informational texts) (p. 3): the evaluation guide repeats the performance objective",
     "Vowel Sound: Aural Discrimination (p. 8): the IPA symbols are garbled in the text layer (e.g. '/æ, Ʒ, ɛ, і, ǝ/'); the PDF is the authority",
     "Handwriting (p. 16): letters b,d,f,h,k,l,t are labelled 'descending' and g,j,p,q,y 'ascending', the reverse of conventional ascender/descender usage; preserved as printed",
     "Document specifies no term/week allocation"]),
 "P2_MATHEMATICS": dict(cls="Primary 2", subject="Mathematics", offset=13, topics=MATH,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — MATHEMATICS PRIMARY 2",
   outcome=r"Learning outcome:\s*(.+)", focal=r"Focal compet\w+:\s*(.+)",
   method_extra="TOC in the text layer (printed page xii / physical 13); printed N = physical N+13; topic titles from the TOC",
   incons=["Fractions (p. 2): numerators and denominators fall on separate lines in the text layer (e.g. '3' / '4' for three quarters); read as three quarters, equivalent fractions 1/2 = 2/4 = 4/8 and 1/3 = 2/6 = 3/9",
     "Multiplication (p. 5): the resources list 'addition and subtraction charts' while the learning activity uses multiplication charts",
     "Money (p. 7): the learning outcome is truncated with '...' in the source",
     "Time (p. 9): the evaluation guide asks pupils to name the day before and after a given day, which is not among the performance objectives",
     "Area (p. 12): content names areas of rectangles, squares, triangles and circles, but the resources list only plane shapes (graph paper, tiles, square, rectangles) and the objectives only compare areas",
     "Three-Dimensional shape (p. 13): the learning outcome names only cube and cuboid but the objectives and content also cover cylinder and sphere; TOC title is singular 'shape', body 'shapes'",
     "Document specifies no term/week allocation"]),
 "P2_YORUBA": dict(cls="Primary 2", subject="Nigerian Languages — Yoruba", offset=14, topics=YORUBA,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — YORUBA LANGUAGE PRIMARY 2",
   outcome=r"Àbájád[^:\n]*:\s*:?\s*(.+)", focal=r"Ìkójú[- ][Òò]ṣùwọn\s*:\s*(.+)",
   method_extra="TOC in the text layer (printed page xiii / physical 14); body footer numbers 1-18 equal the TOC numbers; printed N = physical N+14; themes from each body page header (Àkòrí)",
   incons=["The overview table in the introduction (physical 11-12) lists topics (e.g. Atọ́nà Ilé-ẹ̀kọ́, Atọ́nà Ìwé kíkà, Alífábẹ́ẹ̀tì èdè Yorùbá, Ìṣẹ̀dá gbólóhùn nípa kíkan ọ̀rọ̀) that do not match the Primary 2 table of contents and body pages; the TOC and body are used",
     "Printed 7 'Ìtẹ̀síwájú lórí Àwọ̀: Àwọ̀ gẹ́gẹ́ bí àmì': the title speaks of colours as signs, while the outcome and content are about traffic-control (road) signs",
     "Printed 18 'Ìmọ́rírí': the 'Ìkójú-Òṣùwọn' (scope) line is a copy of the one for printed 17 'Gbólóhùn àsẹ'",
     "Spelling varies inside the document: ọ̀sẹ̀ (TOC) vs ọ̀ṣẹ̀ (body) for 'week'; 'àsẹ' (TOC) vs 'àṣẹ' (body) for 'command'",
     "The PDF text layer detaches tone/dot-below marks from base letters in many words; source_material is preserved as extracted (NFC-normalised) and may contain displaced diacritics; topic titles were set from the TOC",
     "Document specifies no term/week allocation"]),
 "P2_HAUSA": dict(cls="Primary 2", subject="Nigerian Languages — Hausa", offset=13, topics=HAUSA,
   title="NEW REVISED BASIC EDUCATION CURRICULUM — HAUSA LANGUAGE PRIMARY 2",
   outcome=r"Makomar Koyo:\s*(.+)", focal=r"Alƙiblar Ƙwarewa:\s*(.+)",
   method_extra="TOC in the text layer (printed page xii / physical 13); one body page per topic, footer numbers 1-20; printed N = physical N+13; themes from each body page header (Jigo), which agree with the overview table image on physical 11-12",
   incons=["Two topics share the title 'Sauƙaƙan Jumloli' (TOC pages 7 and 10); they are disambiguated here as (1) printed 7 (Karatu da Rubutu: short sentences/story about oneself and what one wants to be) and (2) printed 10 (Harshe: introducing oneself to others)",
     "Printed 17 'Na’urorin Zamani Na Koyon Karatu' and printed 18 'Sauƙaƙan Jumlolin Umarni' carry word-for-word the same Makomar Koyo (learning outcome) text",
     "Printed 14 'Alamomin Hanya': the overview table gives the outcome as identifying road signs 'da kula da su' (and taking care of them), the body page as 'da fahimtar kamannunsu' (and understanding their appearance)",
     "The overview table lists Ginin Gaɓa Mai Haruffa Biyu da Gaɓa Mai Haruffa Uku twice with two outcome wordings (one adds 'tare da tagwan wasali'); the TOC and body have it once",
     "Ƙidaya (printed 13) covers 1 to 200",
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
        off = meta["offset"]; topics = []; footer_mismatch = []
        for seq, (theme, topic) in enumerate(meta["topics"], 1):
            phys = seq + off
            text = page_text(pdf, phys)
            if not text.strip(): raise SystemExit(f"FAIL-CLOSED: empty page text {sid} topic {seq}")
            lines = [l.strip() for l in text.splitlines() if l.strip()]
            footer = re.sub(r"\D", "", lines[-1]) if lines else ""
            if footer != str(seq): footer_mismatch.append((seq, lines[-1][:20]))
            m = re.search(meta["outcome"], text); f = re.search(meta["focal"], text)
            mt = re.search(r"(?:Theme|Jigo|Àkòrí)\s*:\s*([^\n]+)", text)
            body_theme = re.sub(r"\s{2,}.*$", "", mt.group(1)).strip().rstrip(".") if mt else None
            rec = {"class": meta["cls"], "subject": meta["subject"], "toc_sequence": seq, "theme": theme, "topic": topic,
                   "official_page": str(seq), "pdf_physical_page": phys,
                   "pdf_learning_outcome": (re.sub(r"\s{2,}.*$","",m.group(1)).strip() if m else "NOT_FOUND_ON_PAGE"),
                   "term_allocation": "NOT_SPECIFIED", "source_material": text}
            if f: rec["pdf_focal_competency"] = re.sub(r"\s{2,}.*$","",f.group(1)).strip()
            if body_theme and body_theme.replace(" ","") != theme.replace(" ",""): rec["body_header_theme"] = body_theme
            topics.append(rec)
        if footer_mismatch: raise SystemExit(f"FAIL-CLOSED: footer mismatch {sid}: {footer_mismatch}")
        bundle = {"schema_version":"nerdc-topic-source-material-v1","source_id":sid,"class":meta["cls"],"subject":meta["subject"],
          "source_title":meta["title"],"edition":"September 2025",
          "source_url":"OWNER_UPLOADED_2026-12-19 (original portal file number not stated)",
          "binary_sha256":sha,"binary_bytes":os.path.getsize(pdf),"pdf_pages":pages,
          "extraction_method":"pdftotext -layout per physical page, NFC-normalised; "+meta["method_extra"]+"; no term allocation guessed",
          "topic_count":len(topics),"known_source_inconsistencies":meta["incons"],"topics":topics}
        with open(os.path.join(out_dir, sid+".json"),"w",encoding="utf-8") as fh:
            json.dump(bundle, fh, ensure_ascii=False, indent=1); fh.write("\n")
        themes = {}
        for t in topics: themes[t["theme"]] = themes.get(t["theme"],0)+1
        audit[sid] = dict(topics=len(topics), bytes=bundle["binary_bytes"], sha256=sha, pdf_pages=pages, themes=themes,
                          footer_numbers_match_toc=True,
                          missing_outcome=[t["topic"] for t in topics if t["pdf_learning_outcome"]=="NOT_FOUND_ON_PAGE"],
                          body_header_theme_differs=[t["topic"] for t in topics if "body_header_theme" in t])
        print(sid, len(topics), "topics", themes, "| missing outcome:", audit[sid]["missing_outcome"], "| theme diffs:", audit[sid]["body_header_theme_differs"])
    json.dump(audit, open(os.path.join(out_dir,"_p2_build_audit.json"),"w"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
