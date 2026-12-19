#!/usr/bin/env python3
"""Build NERDC Primary 1 source-material bundles from owner-uploaded PDFs.

Inventory-only helper. It reads PDFs, writes JSON bundles in the same
`nerdc-topic-source-material-v1` shape as P1_ENGLISH.json, and never touches
the database, importer, approvals or student access rules.

Usage: build_p1_owner_upload_bundles.py <pdf-dir> <out-dir>
  <pdf-dir> must contain the five owner-uploaded PDFs (matched by SHA-256).

Mapping rules (fail closed):
  * the PDF's SHA-256 must equal the value pinned below;
  * every topic is mapped to the physical page(s) given in TOPIC_MAP, derived
    from the printed footer page numbers (printed N = physical N + OFFSET);
  * the topic-title list comes from the document's own table of contents;
  * no term/week allocation is guessed; no text is generated.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata

PDFS = {
    "P1_MATHEMATICS": dict(sha="fc2c4084a2d8657c8c973d9edc6ee29dfaf52edaf93490f347ea6448ef34c7bb"),
    "P1_YORUBA":      dict(sha="34bd37d7df722948e834679752d1a80ca1db67e54c020a6b881e9f062d5eda89"),
    "P1_IGBO":        dict(sha="2a39b8153b2cacac24f9ba1c426a88c2e0ff9ee46c7842918b8f7d0840aedea9"),
    "P1_HAUSA":       dict(sha="59d020b7f049f1b466fee02da7b080c377d9cec34fd5a23871d6311a7cd2e76e"),
}

N = lambda s: unicodedata.normalize("NFC", s)

# (theme, topic, printed_pages[list], outcome_regex)
MATH = [
 ("Number and Numeration","Whole numbers 1-5",[1]),
 ("Number and Numeration","Whole number 0 (Zero)",[2]),
 ("Number and Numeration","Whole numbers 6-9",[3]),
 ("Number and Numeration","Whole number 10",[4]),
 ("Number and Numeration","Whole Numbers 1-99",[5]),
 ("Number and Numeration","Whole Numbers (Quantitative aptitude on Addition and Subtraction)",[6]),
 ("Number and Numeration","Whole Numbers (Quantitative aptitude on ordering of number)",[7]),
 ("Number and Numeration","Fractions",[8]),
 ("Basic Operations","Addition",[9]),
 ("Basic Operations","Subtraction",[10]),
 ("Basic Operations","Open Sentences (1)",[11]),
 ("Basic Operations","Open Sentence (2)",[12]),
 ("Basic Operations","Money",[13]),
 ("Mensuration and Geometry","Length",[14]),
 ("Mensuration and Geometry","Time",[15]),
 ("Mensuration and Geometry","Weight",[16]),
 ("Mensuration and Geometry","Three dimensional shapes",[17]),
 ("Mensuration and Geometry","Two dimensional shapes",[18]),
 ("Mensuration and Geometry","Data Collection",[19]),
]
YORUBA = [
 ("Ìgbáradì fún Ilé-ẹ̀kọ́","Atọ́nà Ilé-ẹ̀kọ́",[1]),
 ("Ìgbáradì fún Ilé-ẹ̀kọ́","Atọ́nà Ìwé kíkà",[2]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Àmì: Ṣéèpù",[3]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Àwọ̀",[4]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Ọjọ́ inú ọ̀sẹ̀ lédè Yorùbá",[5]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Alífábẹ́ẹ̀tì èdè Yorùbá (1)",[6]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Alífábẹ́ẹ̀tì èdè Yorùbá (2)",[7]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Iṣẹ̀dá sílébù kan láti ara lẹ́tà méjì",[8]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Iṣẹ̀dá ọ̀rọ̀ Yorùbá láti ara sílébù méjì",[9]),
 ("Èdè: Ìwé-kíkà àti Kíkọ","Iṣẹ̀dá gbólóhùn nípa kíkan ọ̀rọ̀ mẹ́ta tàbí mẹ́rin pọ̀",[10]),
 ("Gbígbọ́ àti sísọ","Àyọkà",[11]),
 ("Gbígbọ́ àti sísọ","Àfihàn ara-ẹni pẹ̀lú gbólóhùn kékèké",[12]),
 ("Àṣà","Ìkíni (Olùkọ́ àti akẹ́kọ̀ọ́)",[13]),
 ("Àṣà","Ìkíni (kíkí òbí àti àwọn àgbàlagbà ní àkókò ayẹyẹ àti ìṣẹ̀lẹ̀)",[14]),
 ("Gbígbọ́ àti sísọ","Ṣíṣe Ìbéèrè àti dídáhùn",[15]),
 ("Gbígbọ́ àti sísọ","Ìjíròrò",[16]),
 ("Gbígbọ́ àti sísọ","Ìbéèrè àti ìdáhùn lórí ìjíròrò",[17]),
]
IGBO = [
 ("Nkwadobe Agụmakwụkwọ","Nkwado ụmụaka maka agụmakwụkwọ",[1]),
 ("Mbipụta na Ederede","Ọdịdị akwụkwọ ọgụgụ",[2]),
 ("Mbipụta na Ederede","Ọdịdị akwụkwọ odide ihe",[3]),
 ("Mbipụta na Ederede","Ọdịdị ihe na ọdịdị mmadụ dị iche iche",[4]),
 ("Mbipụta na Ederede","Agba/kọlọ dị iche iche",[5]),
 ("Ịgụ Werewere, Mkpụrụokwu na Aghọtaazaa","Ọgụgụ oge: Ịgụ ụbọchị na izu n’ala Igbo",[6]),
 ("Ịgụ Werewere, Mkpụrụokwu na Aghọtaazaa","Ọgụgụ oge: Mgbe/Oge",[7]),
 ("Mmata Mkpụrụụdaasụsụ","Ọgụgụ na Odide Mkpụrụedemede",[8]),
 ("Ịgụ Werewere, Mkpụrụokwu na Aghọtaazaa","Ntimiwu mfe",[9]),
 ("Ịgụ Werewere, Mkpụrụokwu na Aghọtaazaa","Nkọwa onwe n’ezinụlọ site n’iji ahịrịmfe",[10]),
 ("Omenala, Nsiniwu na Ezi Ụkpụrụ","Ekele n’ọnọdụ dị iche iche",[11]),
 ("Ekwurunọnụ na Nnyocha Agụmagụ","Ọnụọgụgụ nkịtị (1-20)",[12]),
 ("Ekwurunọnụ na Nnyocha Agụmagụ","Ọnụọgụgụ: Ịgụ ego [₦1 - ₦20]",[13]),
 ("Mmata Mkpụrụụdaasụsụ","Ọgụgụ na Odide Mkpụrụedemede/abịịchịị",[14]),
]
HAUSA = [
 ("Shirin Fara Karatu","Dokokin Makaranta",[1]),
 ("Shirin Fara Karatu","Dangantaka Tsakanin Masu Koyo da Mai Koyarwa",[2]),
 ("Shirin Fara Karatu","Shirin Fara Koyon Karatu",[3]),
 ("Shirin Fara Karatu","Shirin Fara Rubutu",[4]),
 ("Karatu da Rubutu","Haruffan Hausa",[5]),
 ("Karatu da Rubutu","Ginin Gaɓa",[6]),
 ("Karatu da Rubutu","Ginin Kalma",[7,8]),
 ("Karatu da Rubutu","Ginin Jumla",[9,10,11]),
 ("Karatu da Rubutu","Gina Nau’o’in Jumla",[12,13]),
 ("Karatu da Rubutu","Karatun Gajeren Labari",[14]),
 ("Karatu da Rubutu","Auna Fahimta",[15]),
 ("Harshe","Ƙidaya",[16]),
 ("Harshe","Launuka",[17]),
 ("Harshe","Tantance Girman Abubuwa",[18,19]),
 ("Harshe","Tantance Sigar Abubuwa",[20]),
 ("Harshe","Alamomin Ƙasar Nijeriya",[21]),
 ("Harshe","Ranakun Mako",[22]),
 ("Harshe","Tattaunawa",[23]),
 ("Harshe","Taɗi",[24]),
 ("Harshe","Sunayen Dabbobi",[25]),
 ("Harshe","Gabatar da Kai cikin Jama’a",[26]),
 ("Adabi","Wasan Yara",[27]),
 ("Adabi","Tatsuniya",[28]),
]

META = {
 "P1_MATHEMATICS": dict(cls="Primary 1", subject="Mathematics", lang="en", offset=12, topics=MATH,
     title="NEW REVISED BASIC EDUCATION CURRICULUM — MATHEMATICS PRIMARY 1", pages=32,
     outcome=r"Learning outcome:\s*(.+)",
     method_extra="TOC read from the rendered table-of-contents image (printed page xi / physical page 12); printed N = physical N+12; Time (printed 15) has no TOPIC cell in the body table, title taken from the TOC",
     incons=["Body table for 'Time' (printed p. 15) has no TOPIC column cell; title 'Time' is from the table of contents and focal competency says 'Reading time on analogue clock' while objectives only cover the idea of time and daily events, not clock reading",
             "Fractions (p. 8) and Money (p. 13): the half/quarter symbols are images and are dropped by the PDF text layer; verified visually: Fractions = identify 1/2 and 1/4; Money fractions of money e.g. 1/2 of 10k",
             "Addition (p. 9) teaching resources list oranges, scissors and fraction charts (copied from the Fractions topic)",
             "Subtraction (p. 10) resources likewise copied from Fractions",
             "Open Sentences (1) and (2) are inconsistently pluralised (TOC: 'Open Sentences (1)', 'Open Sentence (2)')",
             "Document specifies no term/week allocation"]),
 "P1_YORUBA": dict(cls="Primary 1", subject="Nigerian Languages — Yoruba", lang="yo", offset=13, topics=YORUBA,
     title="NEW REVISED BASIC EDUCATION CURRICULUM — YORÙBÁ LANGUAGE PRIMARY 1", pages=31,
     outcome=r"Àbájáde[^:]*:\s*(.+)",
     method_extra="body topic pages carry printed footer numbers 1-17 (physical 14-30); the document's own table of contents (physical 13) numbers them 4-20, an internal offset of +3, so TOC and footer page numbers are both recorded",
     incons=["Table of contents page numbers (4-20) do not match body footer numbers (1-17); body footer numbers are used",
             "Two consecutive topics are both titled 'Alífábẹ́ẹ̀tì èdè Yorùbá' in the TOC; they are disambiguated here as (1) and (2) by body page (identify/read letters; count consonants and vowels, vowel as syllable)",
             "The PDF text layer detaches tone/dot-below marks from base letters in many words; source_material is preserved as extracted (NFC-normalised) and may contain displaced diacritics; topic titles were set from the TOC",
             "Unit title in the body header is 'Àkòrí: Èdè Alákọ̀ọ́bẹ̀rẹ̀ 1' for pages 3-10; overview table calls the theme 'Èdè: Kíkà àti Kíkọ' while the TOC says 'Èdè: Ìwé-kíkà àti Kíkọ'",
             "Days-of-week sample evaluation uses English day names (Sunday, wednesday, Friday)",
             "Document specifies no term/week allocation"]),
 "P1_IGBO": dict(cls="Primary 1", subject="Nigerian Languages — Igbo", lang="ig", offset=13, topics=IGBO,
     title="NEW REVISED BASIC EDUCATION CURRICULUM — IGBO LANGUAGE PRIMARY 1", pages=28,
     outcome=r"Mmụta a tụrụ anya:\s*(.+)",
     method_extra="printed footer N = physical N+13; topic titles from the table of contents (physical 13)",
     incons=["Page header of every curriculum page reads 'KỌRỊKULUM ASỤSỤ IGBO MAKA AGỤMAKWỤKWỌ NDỊ PRAỊMARỊ 1 - 3' although the document is Primary 1 only",
             "The TOC lists printed p. 8 as 'Ọgụgụ na odide mkpụrụedemede/abịịchịị' and printed p. 14 as 'Odide mkpụrụedemede/abịịchịị'; the body heading of p. 14 is 'Ọgụgụ na Odide Mkpụrụedemede/abịịchịị' and its theme is 'Mmata mkpụrụụdaasụsụ', i.e. two near-duplicate alphabet topics",
             "TOC groups pp. 6-10 under one theme but body page headers place p. 8 under 'Mmata Mkpụrụụdaasụsụ'; body headers used",
             "Typographical errors in the source (e.g. stray leading capital letters in the writing-book topic, 'Ọgụgụ oge' spelled 'Ogụgụ oge' in the TOC) are preserved",
             "Document specifies no term/week allocation"]),
 "P1_HAUSA": dict(cls="Primary 1", subject="Nigerian Languages — Hausa", lang="ha", offset=13, topics=HAUSA,
     title="NEW REVISED BASIC EDUCATION CURRICULUM — HAUSA LANGUAGE PRIMARY 1", pages=42,
     outcome=r"Makomar Koyo:\s*(.+)",
     method_extra="printed footer N = physical N+13; theme per the overview-table image (physical 11-12): Shirin Fara Karatu, Karatu da Rubutu, Harshe, Adabi. Multi-page topics: Ginin Kalma 2 pp., Ginin Jumla 3 pp., Gina Nau’o’in Jumla 2 pp., Tantance Girman Abubuwa 2 pp.",
     incons=["Table-of-contents page numbers are offset from body footer numbers by a varying 0-5 pages; body footer numbers are used",
             "Body page headers label nearly every page 'Jigo: Karatu da Rubutu' including Ƙidaya, Launuka, Girman, Sigar, Alamomi, Ranakun Mako, Tattaunawa, Taɗi, Sunayen Dabbobi and Gabatar da Kai; the overview table (physical 11-12) places those under 'Harshe'. The overview-table theme is recorded and the body-header theme kept as body_header_theme",
             "Ginin Jumla pages 9 and 10 repeat identical text (2-3 word sentences); page 11 covers 3-4 word sentences",
             "Auna Fahimta (p. 15) body content is about reading a short folk tale (tatsuniya) and duplicates the Tatsuniya topic (p. 28); Karatun Gajeren Labari (p. 14) has the same structure",
             "Ƙidaya counts 1-50 whereas the Mathematics Primary 1 curriculum covers 1-99",
             "Launuka (p. 17) table rows run past the end of the page in the PDF; the last learning-activity items are split from their column in the text layer",
             "Tantance Sigar Abubuwa (p. 20) 'Ilimi' row repeats 'kalmomi masu nuna girman abubuwa' (copied from the size topic) and its evaluation guide asks to compare sizes, not shapes",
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
        sha = PDFS[sid]["sha"]
        if sha not in found:
            raise SystemExit(f"FAIL-CLOSED: {sid} PDF with sha {sha} not found")
        pdf = found[sha]
        pages = int(re.search(r"Pages:\s+(\d+)", run("pdfinfo", pdf)).group(1))
        if pages != meta["pages"]:
            raise SystemExit(f"FAIL-CLOSED: {sid} has {pages} pages, expected {meta['pages']}")
        off = meta["offset"]
        topics = []
        for seq, (theme, topic, printed) in enumerate(meta["topics"], 1):
            phys = [p + off for p in printed]
            text = "\n".join(page_text(pdf, p) for p in phys)
            if not text.strip():
                raise SystemExit(f"FAIL-CLOSED: empty page text for {sid} topic {seq}")
            m = re.search(meta["outcome"], text)
            body_theme = None
            mt = re.search(r"(?:Theme|Jigo|Ngalaba ọmụmụ|Àkòrí)\s*:\s*([^\n]+)", text)
            if mt:
                body_theme = re.sub(r"\s{2,}.*$", "", mt.group(1)).strip()
            rec = dict(
                **{"class": meta["cls"]}, subject=meta["subject"], toc_sequence=seq,
                theme=theme, topic=topic,
                official_page=",".join(str(p) for p in printed),
                pdf_physical_page=phys[0] if len(phys) == 1 else phys,
                pdf_learning_outcome=(re.sub(r"\s{2,}.*$", "", m.group(1)).strip() if m else "NOT_FOUND_ON_PAGE"),
                term_allocation="NOT_SPECIFIED",
                source_material=text,
            )
            if body_theme and body_theme != theme:
                rec["body_header_theme"] = body_theme
            topics.append(rec)
        bundle = dict(
            schema_version="nerdc-topic-source-material-v1", source_id=sid,
            **{"class": meta["cls"]}, subject=meta["subject"],
            source_title=meta["title"], edition="September 2025",
            source_url="OWNER_UPLOADED_2026-12-19 (original portal file number not stated)",
            binary_sha256=sha, binary_bytes=os.path.getsize(pdf), pdf_pages=pages,
            extraction_method="pdftotext -layout per physical page, NFC-normalised; " + meta["method_extra"] + "; no term allocation guessed",
            topic_count=len(topics), known_source_inconsistencies=meta["incons"], topics=topics,
        )
        with open(os.path.join(out_dir, sid + ".json"), "w", encoding="utf-8") as f:
            json.dump(bundle, f, ensure_ascii=False, indent=1)
            f.write("\n")
        audit[sid] = dict(topics=len(topics), bytes=bundle["binary_bytes"], sha256=sha,
                          missing_outcome=[t["topic"] for t in topics if t["pdf_learning_outcome"] == "NOT_FOUND_ON_PAGE"])
        print(sid, len(topics), "topics; outcomes missing:", audit[sid]["missing_outcome"])
    json.dump(audit, open(os.path.join(out_dir, "_build_audit.json"), "w"), indent=1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
