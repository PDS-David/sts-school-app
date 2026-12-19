#!/usr/bin/env python3
"""Build NERDC source-material bundles (batch 3) from owner-uploaded PDFs.

Bundles: P2 Cultural & Creative Arts, P2 Social and Citizenship Studies, P4 English Studies.
Inventory-only helper (same contract as build_p2_owner_upload_bundles*.py): never touches the
database, importer, approvals or student access rules; no term allocation is guessed.

Usage: build_owner_upload_bundles_batch3.py <pdf-dir> <out-dir>

Fail-closed: SHA-256 and page count must match the pinned values, and every body page used must
carry the printed footer number it is mapped to (physical = printed + OFFSET).
A topic is (theme, title, start_printed_page, start_marker_regex_or_None). A topic runs from its
start (page start, or the first line matching the marker) to the start of the next topic; the last
topic runs to the end of the last body page. Several P4 English topics share one printed page.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata
N = lambda s: unicodedata.normalize("NFC", s)

PDFS = {
 "P2_CCA": dict(sha="4482028ef5b886f7229d05204fc9228c0bc46f001bd03772f6b11784daa1fed7", pages=31),
 "P2_SOCIAL_CITIZENSHIP_STUDIES": dict(sha="3c262baecd0fc25b66b2a6f88c65a004f2826aecbbc60b1101c34dc45b5a12c9", pages=37),
 "P4_ENGLISH": dict(sha="5178716024e91a9f1b81b474d32724bbc60dbf4ec045940e621a5c3509f6e8a0", pages=31),
}
AC,CT,PA = "Arts and Crafts","Culture and Traditions","Performing Arts and Entertainment"
CCA = [(AC,t,i,None) for i,t in enumerate(["Drawing simple objects","Colouring Tools and Materials","Cutting Patterns","Craft Methods and Materials","Functional Arts","Paper Decorations","Basic Shapes","Lines","Colouring","Print"],1)] + \
 [(CT,"Make Up",11,None),(CT,"Cultural Ceremonies in Nigeria",12,None)] + \
 [(PA,t,i,None) for i,t in enumerate(["Writing the Musical Alphabets","Traditional Songs","Traditional Dance","Storytelling","Morals and Values","Playing Roles"],13)]
CV,CU,GV,DE,GL = "Civic Responsibilities and Social Justice","Culture and Identity","Governance","Digital Economy and Financial Literacy","Globalisation and International Relations"
SOC = [(CV,"Citizenship",1,None),(CV,"Community",2,None),(CV,"Leaders in our Community",3,None),(CV,"Followers",4,None),(CV,"Volunteerism",5,None),
 (CV,"Civic Responsibilities and Community Mobilisation",6,None),(CV,"Real Nigerian",7,None),
 (CU,"Culture",8,None),(CU,"Cultural Awareness (traditional practices)",9,None),(CU,"Indigenous Nigerian foods",10,None),
 (CU,"Indigenous Nigerian Foods and nutritional value",11,None),(CU,"Healthy cooking",13,None),(CU,"Attitudes and values",15,None),
 (GV,"Types of governments practised in Nigeria: Traditional system of government",16,None),
 (GV,"Types of governments practised in Nigeria: Colonial Rule",17,None),
 (GV,"Types of governments practised in Nigeria: Democratic government",18,None),
 (GV,"Election",19,None),(GV,"Election Materials",20,None),(GV,"Free and Fair Election",21,None),
 (DE,"Money",22,None),(DE,"Acquisition of Money",23,None),(GL,"Trafficking in persons: Meaning and effects",24,None)]
LS,GA,RD,WR = "Listening and Speaking","Grammatical Accuracy","Reading","Writing"
ENG = [(LS,"Simple Conversations/dialogues using appropriate modal auxiliaries",1,None),(LS,"Dialogue using tag questions",2,None),
 (LS,"Oral Composition: Descriptive and Narrative Composition on various topics",3,None),(LS,"Aural Discrimination in Vowels and Consonants",4,None),
 (LS,"Introduction to Stress",5,None),(LS,"Introduction to Intonation",6,None),
 (GA,"Vocabulary (Common Idioms)",7,r"^Vocabulary\s"),(GA,"Homophones and homograph",7,r"^Homophones"),
 (GA,"Using past, present and future tenses",8,r"^Using past"),(GA,"Nouns and pronouns",8,r"^Nouns and"),(GA,"Adjectives and Adverbs",8,r"^Adjectives and"),
 (RD,"Reading poems, short stories and plays",10,None),
 (GA,"Sense Relations: synonyms antonyms homonyms and hyponyms",11,None),
 (GA,"Vocabulary associated with various fields or contexts such as family, school, sports, health, weather, social media, etc.",12,None),
 (RD,"Comprehension: Reading passages and using contextual clues to get meanings of words.",13,None),
 (RD,"Comprehension; Reading to identify main and supporting ideas.",14,None),
 (WR,"Informal Letters",15,None),(WR,"Narrative and Descriptive Composition",16,None),(LS,"Songs and Poems",17,None)]

META = {
 "P2_CCA": dict(cls="Primary 2", subject="Cultural & Creative Arts", offset=12, last=18, topics=CCA,
   outcome=r"Learning [Oo]utcomes?:\s*(.+)", focal=r"Focal [Cc]ompet\w+:\s*(.+)",
   title="CULTURAL AND CREATIVE ART PRIMARY 2 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical page 12 (printed xi); one body page per topic; printed N = physical N+12",
   incons=["The TOC lists the theme 'Arts and Crafts' for topics 1-10 and 'Culture and Traditions' for 11-12; body headers vary in wording ('Art and Craft', 'Arts and Craft', 'Art and Crafts', 'Culture and Tradition')",
           "Physical page 31 is the back cover; physical pages 1-2 are cover pages",
           "The title is printed 'CULTURAL AND CREATIVE ART' (singular); the repo subject name for Primary 1 is 'Cultural & Creative Arts'",
           "Document specifies no term/week allocation"]),
 "P2_SOCIAL_CITIZENSHIP_STUDIES": dict(cls="Primary 2", subject="Social and Citizenship Studies", offset=12, last=24, topics=SOC,
   outcome=r"Learning [Oo]utcomes?:\s*(.+)", focal=r"Focal [Cc]ompet\w+:\s*(.+)",
   title="SOCIAL AND CITIZENSHIP STUDIES PRIMARY 2 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical page 12 (printed xi); topic spans taken from the TOC start pages (a topic runs to the page before the next one); printed N = physical N+12",
   incons=["Two topics run over two printed pages: 'Indigenous Nigerian Foods and nutritional value' (11-12) and 'Healthy cooking' (13-14); the continuation pages carry no topic header",
           "The TOC page column also lists 'Foreword' with no number and 'Preface iv / Introduction vi / Class level ix' (misaligned header rows); the Overview table is on physical page 11",
           "The two topics 'Indigenous Nigerian foods' (10) and 'Indigenous Nigerian Foods and nutritional value' (11-12) have near-identical titles",
           "The last theme header (physical 36) is printed in capitals ('THEME: Globalisation and International Relations') and the page has a different layout",
           "Physical pages 1-2 are cover pages; physical page 37 is the back cover",
           "Document specifies no term/week allocation"]),
 "P4_ENGLISH": dict(cls="Primary 4", subject="English Studies", offset=13, last=17, topics=ENG,
   outcome=r"Learning [Oo]utcomes?:\s*(.+)", focal=r"Focal [Cc]ompet\w+:\s*(.+)",
   title="ENGLISH STUDIES CURRICULUM PRIMARY 4 (© September 2025, NERDC New Revised Basic Education Curriculum)",
   method_extra="table of contents on physical page 13 (printed xii); printed N = physical N+13; topics sharing a printed page are split at the table row where each starts (physical 20: Idioms/Homophones; physical 21: Tenses/Nouns/Adjectives); continuation pages (no header) are appended to their topic",
   incons=["The body topic cell of the first topic reads 'Conversations/ dialogues using appropriate modal auxiliaries' (no leading 'Simple'); the TOC title (and the existing repo TOC register) keeps 'Simple'",
           "The TOC wording differs slightly from the repo's earlier TOC register (NERDC_PRIMARY4_ENGLISH_STUDIES_TOC.csv) in punctuation/length for four topics (Sense Relations; Vocabulary associated with various fields; the two Comprehension topics); the topic set and order are identical (19)",
           "Printed page 7 holds two topics (Vocabulary (Common Idioms); Homophones and homograph) and printed pages 8-9 hold three (tenses; nouns and pronouns; adjectives and adverbs); the page-level source_material of those topics is a row-split of the page text",
           "Adjectives and Adverbs continues onto printed page 9 with no header",
           "The TOC row for 'Writing' / 'Narrative and Descriptive Composition' / 'Songs and Poems' is scrambled in the text layer (theme labels misplaced); the body headers are used for themes",
           "The TOC lists 'Homophones and homograph' (singular 'homograph') as printed",
           "The TOC lists a page number 16 with a blank topic cell; read as the page of 'Narrative and Descriptive Composition'",
           "'FOREWARD' is the spelling printed in the foreword header; physical pages 1-2 are cover pages and physical page 31 is the back cover",
           "Document specifies no term/week allocation"]),
}
THEME_RE = r"(?:Theme|THEME)\s*:\s*([^\n]*)"

def run(*a): return subprocess.run(a, capture_output=True, text=True, check=True).stdout
def page_text(pdf, n): return N(run("pdftotext","-layout","-f",str(n),"-l",str(n),pdf,"-"))
def clean(s): return re.sub(r"\s{2,}.*$","",s).strip()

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
        off = meta["offset"]; last = meta["last"]; pp = {}
        for pr in range(1, last+1):
            t = page_text(pdf, pr+off); ls = [l.strip() for l in t.splitlines() if l.strip()]
            if not ls or re.sub(r"\D","",ls[-1]) != str(pr): raise SystemExit(f"FAIL-CLOSED: footer mismatch {sid} printed {pr}: {ls[-1:]}")
            pp[pr] = t
        # global stream with markers -> (start offsets)
        stream, starts, pos = "", {}, {}
        for pr in range(1, last+1):
            pos[pr] = len(stream); stream += pp[pr] + "\n"
        offs = []
        for seq,(theme,topic,pg,mark) in enumerate(meta["topics"],1):
            o = pos[pg]
            if mark:
                m = re.search(mark, pp[pg], re.M)
                if not m: raise SystemExit(f"FAIL-CLOSED: marker {mark!r} not on {sid} printed {pg}")
                # the first topic on a shared page owns the page header (theme/outcome/column heads); later ones start at their row
                if seq > 1 and meta["topics"][seq-2][2] == pg: o += m.start()
            offs.append(o)
        if offs != sorted(offs): raise SystemExit(f"FAIL-CLOSED: {sid} topic starts not increasing")
        topics, warn = [], []
        for i,(theme,topic,pg,mark) in enumerate(meta["topics"]):
            end = offs[i+1] if i+1 < len(offs) else len(stream)
            text = stream[offs[i]:end].rstrip()+"\n"
            endpg = max(p for p in pos if pos[p] < end) if end > offs[i] else pg
            if i+1 < len(offs) and offs[i+1] == pos[endpg]: endpg -= 1
            first = pp[pg]
            if topic.split()[0].casefold().rstrip(":;,") not in text.casefold(): warn.append(f"topic {i+1}: first word of title not in topic text")
            m = re.search(meta["outcome"], first); f = re.search(meta["focal"], first); mt = re.search(THEME_RE, first)
            body_theme = clean(mt.group(1)).rstrip(".") if mt else ""
            rec = {"class":meta["cls"],"subject":meta["subject"],"toc_sequence":i+1,"theme":theme,"topic":topic,
                   "official_page": f"{pg}" if endpg==pg else f"{pg}-{endpg}",
                   "pdf_physical_page": pg+off if endpg==pg else [p+off for p in range(pg,endpg+1)],
                   "pdf_learning_outcome": clean(m.group(1)) if m else "NOT_FOUND_ON_PAGE",
                   "term_allocation":"NOT_SPECIFIED","source_material":text}
            if f: rec["pdf_focal_competency"] = clean(f.group(1))
            if mark: rec["shared_page_split"] = True
            if body_theme and body_theme.replace(" ","").casefold() != theme.replace(" ","").casefold(): rec["body_header_theme"] = body_theme
            topics.append(rec)
        bundle = {"schema_version":"nerdc-topic-source-material-v1","source_id":sid,"class":meta["cls"],"subject":meta["subject"],
          "source_title":meta["title"],"edition":"September 2025",
          "source_url":"OWNER_UPLOADED_2026-12-19 (original portal file number not stated)",
          "binary_sha256":sha,"binary_bytes":os.path.getsize(pdf),"pdf_pages":pages,
          "extraction_method":"pdftotext -layout per physical page, NFC-normalised; "+meta["method_extra"]+"; no term allocation guessed",
          "topic_count":len(topics),"known_source_inconsistencies":meta["incons"],"topics":topics}
        with open(os.path.join(out_dir,sid+".json"),"w",encoding="utf-8") as fh:
            json.dump(bundle, fh, ensure_ascii=False, indent=1); fh.write("\n")
        themes = {}
        for t in topics: themes[t["theme"]] = themes.get(t["theme"],0)+1
        audit[sid] = dict(topics=len(topics), bytes=bundle["binary_bytes"], sha256=sha, pdf_pages=pages, themes=themes, footer_numbers_match=True,
                          warnings=warn, missing_outcome=[t["topic"] for t in topics if t["pdf_learning_outcome"]=="NOT_FOUND_ON_PAGE"],
                          body_header_theme_differs=[t["topic"] for t in topics if "body_header_theme" in t])
        print(sid, len(topics), themes, "| warn:", warn, "| no-outcome:", audit[sid]["missing_outcome"], "| theme diffs:", audit[sid]["body_header_theme_differs"])
    json.dump(audit, open(os.path.join(out_dir,"_batch3_build_audit.json"),"w"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
