#!/usr/bin/env python3
"""Fingerprint and extract SS2 NERDC table-of-contents records.

Only curriculum TOC titles and printed page references are extracted. No
lesson bodies, term allocations, or student curriculum activation are created.
"""
from __future__ import annotations
import hashlib, json, re
from pathlib import Path
import fitz
from PIL import Image
import pytesseract

ROOT = Path("docs/curriculum/secondary/ss2/nerdc-2025")
OUT = Path("docs/curriculum/secondary/ss2")
HEADING = re.compile(r"^\s*(?:TABLE\s+OF\s+CONTENTS?|CONTENTS)\s*$", re.I | re.M)
PAGE_TOKEN = re.compile(r"^(?:[0-9]{1,3}|[ivxlcdm]{1,8})$", re.I)
CLASS_TOKEN = re.compile(r"\bSSS?\s*(?:([123])|(I{1,3}))\b", re.I)

SUBJECTS = {
 "NERDC-AGSC-SS2-curriculum.pdf": "Agricultural Science",
 "NERDC-BIOLOGY-SS2-curriculum.pdf": "Biology",
 "NERDC-CATERINGNCRAFT-SS2-curriculum.pdf": "Catering Craft Practices",
 "NERDC-CHM-SS2-curriculum.pdf": "Chemistry",
 "NERDC-CITIZENSHIP-SS2-curriculum.pdf": "Citizenship and Heritage Studies",
 "NERDC-COMMERCE-SS2-curriculum.pdf": "Commerce",
 "NERDC-CRS-SS2-curriculum.pdf": "Christian Religious Studies",
 "NERDC-DIGITALTECH-SS2-curriculum.pdf": "Digital Technologies",
 "NERDC-ECONS-SS2-curriculum.pdf": "Economics",
 "NERDC-ENGLISH-SS2-curriculum.pdf": "English Language",
 "NERDC-FA-SS2-curriculum.pdf": "Financial Accounting",
 "NERDC-FOOD&NUT-SS2-curriculum.pdf": "Foods and Nutrition",
 "NERDC-FRENCH-SS2-curriculum.pdf": "French",
 "NERDC-GOEG-SS2-curriculum.pdf": "Geography",
 "NERDC-GOVT-SS2-curriculum.pdf": "Government",
 "NERDC-HEALTHEDUCATION-SS2-curriculum.pdf": "Health Education",
 "NERDC-HOMEMANGMT-SS2-curriculum.pdf": "Home Management",
 "NERDC-IRS-SS2-curriculum.pdf": "Islamic Religious Studies",
 "NERDC-LITNENG-SS2-curriculum.pdf": "Literature-in-English",
 "NERDC-MARKETING-SS2-curriculum.pdf": "Marketing",
 "NERDC-MATHEMATICS-SS2-curriculum.pdf": "General Mathematics",
 "NERDC-NIGERIANHISTORY-SS2-curriculum.pdf": "Nigerian History",
 "NERDC-PHY-SS2-curriculum.pdf": "Physics",
 "NERDC-TD-SS2-curriculum.pdf": "Technical Drawing",
 "NERDC-TRADE-COMPUTER HARDWARE-SS2-curriculum.pdf": "Computer Hardware and GSM Repairs",
 "NERDC-TRADE-COSMETHOLOGY-SS2-curriculum.pdf": "Beauty and Cosmetology",
 "NERDC-TRADE-CROP PRODUCTION-SS2-curriculum.pdf": "Crop Production",
 "NERDC-TRADE1-LIVESTOCK-SS2-curriculum.pdf": "Livestock Farming",
 "NERDC-TRADE1-SOLAR-SS2-curriculum.pdf": "Solar Photovoltaic System Installation and Maintenance",
 "NERDC-TRADE2-FASHION-SS2-curriculum.pdf": "Fashion Design and Garment Making",
 "NERDC-VA-SS2-curriculum.pdf": "Visual Arts",
}

def ocr_page(page) -> str:
    pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
    image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    return pytesseract.image_to_string(image, config="--psm 6")

def manifest_hashes() -> dict[str, str]:
    manifest = ROOT / "SHA256SUMS"
    values: dict[str, str] = {}
    for line in manifest.read_text(encoding="utf-8").splitlines():
        match = re.match(r"^([a-f0-9]{64})\s+\*?(.+?)\s*$", line)
        if match:
            values[match.group(2)] = match.group(1)
    return values

def toc_pages_for(doc) -> tuple[list[dict], bool]:
    texts = [doc[i].get_text("text", sort=True).strip() for i in range(min(len(doc), 35))]
    heading = next((i for i, value in enumerate(texts) if HEADING.search(value)), None)
    used_ocr = False
    if heading is None:
        for i in range(min(len(doc), 22)):
            ocr = ocr_page(doc[i])
            if HEADING.search(ocr):
                texts[i] = ocr.strip()
                heading = i
                used_ocr = True
                break
    if heading is None:
        return [], used_ocr
    selected = []
    for i in range(heading, min(heading + 4, len(doc))):
        value = texts[i] or doc[i].get_text("text", sort=True).strip()
        if i > heading and re.search(r"\bCURRICULUM\s+SSS?\s*[123]\b", value, re.I):
            break
        if i == heading or re.search(r"\b(?:PAGE\s+(?:NUMBER|NO\.?)|CLASS\s+LEVEL)\b", value, re.I):
            if not value and not used_ocr:
                value = doc[i].get_text("text", sort=True).strip()
            if value:
                selected.append({"pdf_page": i + 1, "text": value, "ocr": used_ocr and not bool(doc[i].get_text("text").strip())})
        elif i > heading and not value.strip():
            continue
        elif i > heading:
            # A continuation TOC page can omit its heading but retain topic rows.
            if re.search(r"\b(?:TOPIC|TOPICS)\b", value, re.I) and re.search(r"\b(?:PAGE|NUMBER|NO)\b", value, re.I):
                selected.append({"pdf_page": i + 1, "text": value, "ocr": False})
            else:
                break
    return selected, used_ocr

def parse_topic_rows(page, text: str) -> list[dict]:
    words = page.get_text("words", sort=True)
    if not words:
        words = []
    groups: dict[tuple[int, int], list] = {}
    for word in words:
        groups.setdefault((int(word[5]), int(word[6])), []).append(word)
    ordered = sorted(groups.values(), key=lambda row: (min(w[1] for w in row), min(w[0] for w in row)))
    header = None
    for row in ordered:
        normalized = [str(w[4]).strip(" :").lower() for w in row]
        if any(value in ("topic", "topics") for value in normalized) and any(value in ("theme", "level", "class") for value in normalized):
            header = row
            break
    if header is None:
        # OCR or unusual layout: conservative line parser, preserving page references.
        results = []
        after_header = False
        for raw in text.splitlines():
            if re.search(r"\b(?:TOPIC|TOPICS)\b", raw, re.I):
                after_header = True
                continue
            if not after_header:
                continue
            match = re.match(r"^(.*?)(?:\s{2,}|\s+)([0-9]{1,3}|[ivxlcdm]{1,8})\s*$", raw.strip(), re.I)
            if not match:
                continue
            chunks = [x.strip() for x in re.split(r"\s{2,}", match.group(1).strip()) if x.strip()]
            title = chunks[-1] if chunks else ""
            if title and not re.fullmatch(r"SSS?\s*(?:[123]|I{1,3})", title, re.I):
                results.append({"title": title, "official_page": match.group(2)})
        return results

    topic_x = min(float(w[0]) for w in header if str(w[4]).strip(" :").lower() in ("topic", "topics"))
    header_y = max(float(w[3]) for w in header)
    page_x = None
    for row in ordered:
        if min(float(w[1]) for w in row) > header_y + 35:
            break
        if any(str(w[4]).strip(" :").lower() == "page" for w in row):
            page_x = min(float(w[0]) for w in row if str(w[4]).strip(" :").lower() == "page")
    results = []
    for row in ordered:
        if min(float(w[1]) for w in row) <= header_y + 2:
            continue
        row = sorted(row, key=lambda w: float(w[0]))
        page_word = None
        for word in reversed(row):
            token = str(word[4]).strip(" .:")
            if PAGE_TOKEN.fullmatch(token) and (page_x is None or float(word[0]) >= page_x - 25):
                page_word = word
                break
        if page_word is None and page_x is not None:
            continue
        upper_x = float(page_word[0]) - 2 if page_word else (page_x - 2 if page_x is not None else float("inf"))
        topic_words = [w for w in row if float(w[0]) >= topic_x - 4 and float(w[0]) < upper_x]
        title = " ".join(str(w[4]) for w in topic_words).strip()
        title = re.sub(r"\s+", " ", title).strip(" .")
        if not title:
            continue
        if re.fullmatch(r"SSS?\s*(?:[123]|I{1,3})", title, re.I):
            continue
        if title.lower() in ("foreword", "preface", "introduction", "contents", "page number", "page no"):
            continue
        page_value = str(page_word[4]).strip(" .:") if page_word else None
        if results and results[-1]["title"].lower().endswith((" and", " of", " the", " for", " in")):
            results[-1]["title"] += " " + title
            if results[-1]["official_page"] is None:
                results[-1]["official_page"] = page_value
            continue
        results.append({"title": title, "official_page": page_value})
    return results

def class_numbers(text: str) -> list[int]:
    found = []
    for match in CLASS_TOKEN.finditer(text):
        value = match.group(1) or {"I": "1", "II": "2", "III": "3"}.get((match.group(2) or "").upper())
        if value:
            found.append(int(value))
    return sorted(set(found))

def main() -> None:
    manifest = manifest_hashes()
    pdfs = sorted(ROOT.glob("*.pdf"))
    if len(pdfs) != 31 or len(manifest) != 31:
        raise SystemExit(f"Expected 31 PDFs and 31 manifest entries; found {len(pdfs)} PDFs and {len(manifest)} hashes")
    records = []
    for pdf in pdfs:
        raw = pdf.read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        if manifest.get(pdf.name) != digest:
            raise SystemExit(f"SHA256SUMS mismatch: {pdf.name}")
        doc = fitz.open(stream=raw, filetype="pdf")
        toc_pages, used_ocr = toc_pages_for(doc)
        full_evidence = "\n".join([p["text"] for p in toc_pages] + [doc[i].get_text("text", sort=True) for i in range(min(len(doc), 18))])
        classes = class_numbers(full_evidence)
        topics = []
        for item in toc_pages:
            page = doc[item["pdf_page"] - 1]
            rows = parse_topic_rows(page, item["text"])
            for row in rows:
                if not any(existing["title"].casefold() == row["title"].casefold() for existing in topics):
                    topics.append({**row, "source_pdf_page": item["pdf_page"]})
        source_class = classes[0] if len(classes) == 1 else None
        if source_class == 2 and topics:
            status = "READY_FOR_MANUAL_TOPIC_REVIEW"
        elif source_class is not None and source_class != 2:
            status = "CLASS_MISMATCH"
        elif not toc_pages:
            status = "OCR_OR_TOC_REVIEW_REQUIRED"
        else:
            status = "CLASS_OR_TOPIC_REVIEW_REQUIRED"
        records.append({
            "source_id": "SS2_" + re.sub(r"[^A-Z0-9]+", "_", pdf.stem.upper()).strip("_"),
            "class_name": "SS 2" if source_class == 2 else (f"SS {source_class}" if source_class else None),
            "source_class_numbers": classes,
            "subject": SUBJECTS[pdf.name],
            "source_title": f"New Revised Senior Secondary School Curriculum — {SUBJECTS[pdf.name]}",
            "edition": "2025 (owner-supplied PDF archive)",
            "filename": pdf.name,
            "sha256": digest,
            "bytes": len(raw),
            "pdf_pages": len(doc),
            "toc_pdf_pages": [p["pdf_page"] for p in toc_pages],
            "extraction_method": "OCR" if used_ocr else "TEXT",
            "topic_count": len(topics),
            "topics": [{"topic_index": i + 1, **topic} for i, topic in enumerate(topics)],
            "term_allocation": "NOT_ASSIGNED_FROM_TOC",
            "status": status,
        })
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "SS2_NERDC_TOPIC_CATALOG.json").write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "SS2_TOC_SOURCE_TEXT.json").write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    summary = {
        "pdf_count": len(records),
        "checksum_verified": sum(r["sha256"] == manifest[r["filename"]] for r in records),
        "ready_for_manual_review": sum(r["status"] == "READY_FOR_MANUAL_TOPIC_REVIEW" for r in records),
        "class_mismatch": sum(r["status"] == "CLASS_MISMATCH" for r in records),
        "ocr_or_toc_review": sum(r["status"] == "OCR_OR_TOC_REVIEW_REQUIRED" for r in records),
        "total_topics": sum(r["topic_count"] for r in records),
    }
    print(json.dumps(summary, indent=2))

if __name__ == "__main__":
    main()
