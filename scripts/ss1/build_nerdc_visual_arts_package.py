#!/usr/bin/env python3
"""Generate source-backed SS1 Visual Arts lessons and registers from the pinned NERDC PDF."""
from __future__ import annotations
import argparse, csv, hashlib, re
from pathlib import Path
import fitz

SOURCE_FILE = "NERDC-VISUALARTS-SS1-curriculum.pdf"
SOURCE_URL = "https://lmis.nerdcportals.com.ng/sss_1/necurrdc/24.pdf"
EXPECTED_SHA256 = "1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0"
EXPECTED_BYTES = 2068044
EXPECTED_PAGES = 39
INDEX_PATH = Path("docs/ss1/sources/nerdc-october-2025/topic-outcome-index.csv")
MANIFEST_PATH = Path("docs/ss1/sources/nerdc-october-2025/manifest.csv")

HEADER_PATTERNS = {
    "objectives": r"OBJECTIVES",
    "content": r"CONTENT",
    "key": r"KEY\s+COMPETENCIES",
    "activity": r"LEARNING\s+ACTIVIT",
    "teaching": r"TEACHING",
    "evaluation": r"EVALUATION",
}

def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def read_rows(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))

def header_x(page, pattern: str):
    found = []
    for block in page.get_text("blocks"):
        x0, y0, x1, y1, value, *_ = block
        if 100 <= y0 < 135 and re.search(pattern, value, re.I):
            found.append(x0)
    return min(found) if found else None

def all_header_templates(document):
    templates = []
    for page in document:
        values = {name: header_x(page, pattern) for name, pattern in HEADER_PATTERNS.items()}
        if all(value is not None for value in values.values()):
            templates.append((page.number, values))
    if not templates:
        raise ValueError("No complete Visual Arts table-header template found")
    return templates

def column_bounds(page, templates):
    values = {name: header_x(page, pattern) for name, pattern in HEADER_PATTERNS.items()}
    nearest = min(templates, key=lambda item: abs(item[0] - page.number))[1]
    for name, value in values.items():
        if value is None:
            values[name] = nearest[name]
    return {
        "objectives": (values["objectives"] - 40, values["content"] - 30),
        "content": (values["content"] - 40, values["key"] - 30),
        "key": (values["key"] - 30, values["activity"] - 30),
        "activity": (values["activity"] - 30, values["teaching"] - 30),
        "resources": (values["teaching"] - 30, values["evaluation"] - 30),
        "evaluation": (values["evaluation"] - 30, page.rect.width),
    }

def column_text(page, bounds, include_objective_lead_in=False):
    left, right = bounds
    selected = []
    for block in page.get_text("blocks"):
        x0, y0, x1, y1, value, *_ = block
        if y0 <= 140 or not value.strip():
            continue
        in_column = left <= x0 < right
        lead_in = include_objective_lead_in and re.search(
            r"Students\s+should\s+be\s+able\s+to", value, re.I
        )
        if in_column or lead_in:
            value = value.strip()
            if re.fullmatch(r"\d+", value):
                continue
            selected.append((y0, x0, value))
    return "\n".join(value for _, _, value in sorted(selected))

def parse_objectives(text: str) -> list[tuple[int, str]]:
    lead = re.search(r"Students\s+should\s+be\s+able\s+to\s*:", text, re.I)
    if not lead:
        raise ValueError("Could not locate the source performance-objective lead-in")
    tail = re.sub(r"\s+", " ", text[lead.end():]).strip()
    markers = list(re.finditer(r"(?<!\d)(\d{1,2})\s*\.\s*", tail))
    results = []
    for index, marker in enumerate(markers):
        end = markers[index + 1].start() if index + 1 < len(markers) else len(tail)
        value = tail[marker.end():end].strip(" ;,.")
        if value:
            results.append((int(marker.group(1)), value))
    return results

def header_value(page, label: str) -> str:
    pattern = r"Learning Outcomes?" if label.lower() == "learning outcome" else re.escape(label)
    match = re.search(pattern + r"\s*:?\s*([^\n]+)", page.get_text("text"), re.I)
    return match.group(1).strip() if match else ""

def slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")

def teacher_activity(title: str) -> tuple[str, str]:
    key = title.lower()
    if "elements and principles" in key:
        return ("Create a small composition using at least three visual elements and two design principles. Learners annotate how line, shape, texture, balance, contrast or emphasis supports the composition.", "A labelled composition and short artist statement.")
    if "drawing" in key or "perspective" in key or "nature/life" in key:
        return ("Use a teacher-approved still-life or natural subject. Learners make observation sketches, test line and shading approaches, and explain how proportion, contour, texture or perspective was applied.", "A dated sketchbook sequence showing observation, development and a final drawing.")
    if "artform" in key:
        return ("Learners sort teacher-approved images into artform categories, explain their classifications and compare purpose, material and context.", "A comparison chart with labelled examples and source credits.")
    if "portfolio" in key:
        return ("Learners select and arrange original class works in a simple handmade portfolio, adding titles, dates, media and brief reflections.", "A labelled portfolio with an inventory and reflection.")
    if "motif" in key or "indigenous" in key:
        return ("Study selected Nigerian motifs using contextual, teacher-approved sources. Learners identify origin and meaning, then develop an original design that acknowledges its references and avoids copying sacred or restricted imagery.", "A contextual research note and original design with source attribution.")
    if "materials" in key or "tools" in key or "equipment" in key:
        return ("Set up a supervised materials station. Learners identify the purpose and safe handling of approved drawing, painting, textile or modelling materials and complete a care checklist.", "A labelled materials chart and safe-use checklist.")
    if "safety" in key:
        return ("Conduct a teacher-led studio safety audit using a fictional or staged workspace. Learners identify hazards, assess risk and propose safe storage, ventilation, hygiene and disposal practices.", "A hazard map and practical safety checklist.")
    if "improvisation" in key:
        return ("Using clean, safe, teacher-approved reusable materials, learners prototype an artwork and explain how the material choice supports the intended form. Avoid sharp, contaminated or chemically treated waste.", "A prototype, process record and explanation of material choices.")
    if "terminolog" in key:
        return ("Build an illustrated glossary of art terms, matching each term to a small original example or teacher-approved image.", "An illustrated glossary with accurate labels and examples.")
    if "technique" in key:
        return ("Create a technique sampler using safe, water-based or dry media. Learners practise selected drawing, painting, printmaking, textile or modelling techniques and compare their effects.", "A technique sampler with labels and a short comparison.")
    if "colour" in key:
        return ("Create a colour wheel and a small set of colour-mixing studies. Learners classify colours and describe relationships used in an original composition.", "A colour wheel, mixing chart and original colour study.")
    if "abstract" in key:
        return ("Transform a natural or geometric form into an abstract composition through simplification, distortion or stylisation; learners explain their choices.", "An original abstract composition and reflection.")
    if "global" in key:
        return ("Compare selected global artforms with Nigerian examples, identifying influence, context and distinctive features without treating cultures as interchangeable.", "A comparative visual study with credited sources.")
    if "museum" in key or "gallery" in key:
        return ("Design a mini museum or gallery layout showing display, movement, labels, access and preservation considerations.", "A labelled floor plan and short curatorial rationale.")
    if "artist" in key:
        return ("Prepare research cards on selected traditional, contemporary Nigerian and international artists. Compare media, style, context and contributions using credited sources.", "Artist profiles and a comparative visual analysis.")
    if "career" in key:
        return ("Map visual-arts careers to the skills, training and professional responsibilities each requires; learners identify possible pathways from fictional profiles.", "A career map and skills pathway.")
    if "entrepreneurship" in key:
        return ("Develop a simple art-business idea using fictional market information, a sample cost sheet, audience profile and ethical marketing plan.", "A one-page business canvas and sample budget using fictional data.")
    return ("Use teacher-approved visual examples and an original practical task. Learners explain the topic, apply the relevant skill and reflect on decisions made.", "A labelled artwork, short analysis and process reflection.")

def write_csv(path: Path, headers: list[str], rows: list[list[object]]) -> None:
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(headers)
        writer.writerows(rows)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path("."))
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    root = args.repo_root
    pdf = args.pdf
    manifest = next((row for row in read_rows(root / MANIFEST_PATH) if row["filename"] == SOURCE_FILE), None)
    if not manifest:
        raise SystemExit("Visual Arts source manifest row not found")
    expected_bytes = int(manifest["bytes"])
    expected_hash = manifest["sha256"]
    expected_pages = int(manifest["pages"])
    if expected_bytes != EXPECTED_BYTES or expected_hash != EXPECTED_SHA256 or expected_pages != EXPECTED_PAGES:
        raise SystemExit("Repository source manifest does not match the pinned Visual Arts PDF fingerprint")
    if pdf.stat().st_size != expected_bytes or digest(pdf) != expected_hash:
        raise SystemExit("Downloaded Visual Arts PDF does not match the source manifest fingerprint")
    document = fitz.open(pdf)
    if len(document) != expected_pages:
        raise SystemExit(f"Expected {expected_pages} PDF pages; found {len(document)}")
    topics = [row for row in read_rows(root / INDEX_PATH) if row["filename"] == SOURCE_FILE]
    topics.sort(key=lambda row: int(row["actual_pdf_page"]))
    if len(topics) != 22:
        raise SystemExit(f"Expected 22 Visual Arts topic index rows; found {len(topics)}")
    templates = all_header_templates(document)

    out = args.output_dir
    lesson_dir = out / "lessons"
    lesson_dir.mkdir(parents=True, exist_ok=True)
    topic_rows, objective_rows, alignment_rows, assessment_sections = [], [], [], []

    for number, row in enumerate(topics, 1):
        printed = int(row["printed_page_number"])
        physical = int(row["actual_pdf_page"])
        end_printed = int(topics[number]["printed_page_number"]) - 1 if number < len(topics) else 27
        end_physical = physical + (end_printed - printed)
        if physical < 1 or end_physical > len(document):
            raise SystemExit(f"Invalid source page range for {row['topic']}")
        page = document[physical - 1]
        pages = [document[p - 1] for p in range(physical, end_physical + 1)]
        bounds = column_bounds(page, templates)
        objective_text = "\n".join(column_text(p, bounds["objectives"], True) for p in pages)
        objectives = parse_objectives(objective_text)
        if not objectives:
            raise SystemExit(f"No performance objectives extracted for topic {number}: {row['topic']}")
        source_columns = {
            name: "\n\n".join(column_text(p, bounds[name]) for p in pages).strip()
            for name in ["content", "key", "activity", "resources", "evaluation"]
        }
        learning_outcome = header_value(page, "learning outcome") or row["learning_outcome"]
        focal_competence = header_value(page, "focal competence")
        topic_id = f"SS1-VA-NERDC25-T{number:02d}"
        title = row["topic"]
        theme = row["topic_page_theme"]
        toc_theme = row["toc_theme"]
        topic_rows.append([
            topic_id, "SS1", "Visual Arts", "October 2025", number, title,
            theme, toc_theme, learning_outcome, printed, end_printed,
            physical, end_physical, row["topic_title_review_status"]
        ])
        for objective_number, objective in objectives:
            objective_rows.append([
                f"{topic_id}-OBJ{objective_number:02d}", "SS1", "Visual Arts",
                "October 2025", number, title, theme, objective,
                "NERDC_SOURCE_TEXT_EXTRACTION_PENDING_VISUAL_QA",
                printed, physical, "pending_visual_and_subject_lead_review"
            ])
        activity, evidence = teacher_activity(title)
        lines = [
            f"# SS1 Visual Arts — Topic {number}: {title}", "",
            f"**Theme in topic page:** {theme}  ",
            f"**Theme in table of contents:** {toc_theme}  ",
            f"**Source locator:** October 2025 NERDC SS1 Visual Arts, printed pp. {printed}–{end_printed}; physical PDF pp. {physical}–{end_physical}.  ",
            "**School term/week:** Not assigned; the NERDC source does not specify term/week allocation.  ",
            "**Review status:** Draft; topic-title review, full visual source check and subject-lead approval pending.", "",
            "## NERDC learning outcome", "", learning_outcome, "",
            "## NERDC focal competence", "", focal_competence or "See the source page; visual verification pending.", "",
            "## Source performance objectives", ""
        ]
        lines += [f"{i}. {value}" for i, value in objectives]
        lines += [
            "", "## NERDC knowledge and skills (source text extraction)", "",
            source_columns["content"] or "No separate text extracted; inspect the rendered source page.",
            "", "## NERDC key competencies and values", "",
            source_columns["key"] or "No separate text extracted; inspect the rendered source page.",
            "", "## NERDC learning activities", "",
            source_columns["activity"] or "No separate text extracted; inspect the rendered source page.",
            "", "## NERDC teaching and learning resources", "",
            source_columns["resources"] or "No separate text extracted; inspect the rendered source page.",
            "", "## NERDC evaluation guide", "",
            source_columns["evaluation"] or "No separate text extracted; use the source objectives and confirm with the subject lead.",
            "", "## Suggested practical sequence (teacher-authored draft)", "",
            "1. Introduce the topic with a short explanation and teacher-approved visual examples.",
            f"2. {activity}",
            "3. Learners present their process and compare their work with the source performance objectives.",
            "", "## Assessment and evidence", "",
            "Use the source objectives and NERDC evaluation guide above as criteria. " + evidence,
            "", "## Studio safety, cultural respect and copyright", "",
            "- Use age-appropriate, non-toxic materials; ensure ventilation and teacher supervision for tools, heat, chemicals, kilns or electrical equipment.",
            "- Do not use blades, solvents, unknown substances or contaminated waste without an approved risk assessment and direct supervision.",
            "- Discuss Nigerian cultural motifs and heritage in context; do not reproduce sacred or restricted symbols without appropriate context and permission.",
            "- Credit artists and image sources. Use teacher-approved or appropriately licensed reference images; learners should identify their own original contributions.",
            "", "## Source and review notes", "",
            f"- Official NERDC PDF: {SOURCE_URL}",
            f"- Source SHA-256: {expected_hash}",
            f"- Topic-title review status in source index: {row['topic_title_review_status']}",
            "- Objective and table-column text was extracted from the PDF text layer; verify against rendered page images before approval.",
            "- No school term/week, teacher assignment or student release is inferred."
        ]
        (lesson_dir / f"{number:02d}-{slug(title)}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
        assessment_sections.append(
            f"## Topic {number} — {title}\n\n" + "\n".join(f"- {value}" for _, value in objectives)
        )
        alignment_rows.append([
            "SS1", "Visual Arts", "October 2025", number, title, theme, toc_theme,
            printed, end_printed, physical, end_physical,
            "NOT_SPECIFIED", "NOT_ASSIGNED", "NOT_ASSIGNED",
            "NOT_CONFIRMED", "NERDC_TOPIC_ONLY"
        ])

    write_csv(out / "SOURCE_TOPIC_INDEX.csv",
        ["topic_id","class_name","subject","source_edition","nerdc_topic_number","topic_name","topic_page_theme","toc_theme","learning_outcome","official_printed_page_start","official_printed_page_end","physical_pdf_page_start","physical_pdf_page_end","topic_title_review_status"],
        topic_rows)
    write_csv(out / "OBJECTIVE_REGISTER.csv",
        ["objective_id","class_name","subject","source_edition","nerdc_topic_number","topic_name","theme","source_performance_objective_text","source_origin","official_printed_page","physical_pdf_page","review_status"],
        objective_rows)
    write_csv(out / "TOPIC_ALIGNMENT.csv",
        ["class_name","subject","source_edition","nerdc_topic_number","topic_name","topic_page_theme","toc_theme","official_printed_page_start","official_printed_page_end","physical_pdf_page_start","physical_pdf_page_end","nerdc_term_allocation","school_term","school_week","school_offering_status","alignment_status"],
        alignment_rows)
    (out / "ASSESSMENT_OBJECTIVE_BANK.md").write_text(
        "# SS1 Visual Arts — objective-aligned assessment bank\n\n"
        "Convert each source performance objective below into an appropriate written, oral, visual-analysis or supervised practical assessment. Use portfolio evidence and a clear process rubric. Local mark allocations and accommodations require subject-lead approval.\n\n"
        + "\n\n".join(assessment_sections) + "\n", encoding="utf-8")
    (out / "VALIDATION.md").write_text(
        "# SS1 Visual Arts package validation\n\n"
        f"- Official PDF bytes: {pdf.stat().st_size}\n- SHA-256: {expected_hash}\n- PDF pages: {len(document)}\n"
        f"- NERDC topics indexed: {len(topics)}\n- Performance objectives extracted: {len(objective_rows)}\n"
        f"- Individual lesson drafts: {len(topics)}\n- Topic alignment rows: {len(alignment_rows)}\n"
        "- Source table columns included: Knowledge/Skills, Key Competencies/Values, Learning Activities, Teaching/Learning Resources and Evaluation Guide.\n"
        "- Term/week assignment: none; NERDC source does not specify it.\n"
        "- School offering and teacher availability: not confirmed.\n"
        "- Full page-image verification, subject-lead review, practical safety review and local assessment approval: pending.\n"
        "- No production import, database write, migration, deployment or student-facing release.\n",
        encoding="utf-8")
    print(f"Generated {len(topics)} Visual Arts lessons and {len(objective_rows)} performance objectives.")

if __name__ == "__main__":
    main()
