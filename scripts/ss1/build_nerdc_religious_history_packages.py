#!/usr/bin/env python3
"""Build source-backed SS1 Islamic Studies, CRS and Nigerian History packages."""
from __future__ import annotations
import argparse, csv, hashlib, re, unicodedata
from pathlib import Path
import fitz

INDEX_PATH = Path("docs/ss1/sources/nerdc-october-2025/topic-outcome-index.csv")
MANIFEST_PATH = Path("docs/ss1/sources/nerdc-october-2025/manifest.csv")
SUBJECTS = {
    "NERDC-IRS-SS1-curriculum.pdf": {
        "name": "Islamic Studies", "code": "IS", "slug": "islamic-studies",
        "source_url": "https://lmis.nerdcportals.com.ng/sss_1/necurrdc/18.pdf",
        "local_pdf": "nerdc-islamic-studies-ss1.pdf", "topics": 21, "objectives": 82,
    },
    "NERDC-CRS-SS1-curriculum.pdf": {
        "name": "Christian Religious Studies", "code": "CRS", "slug": "crs",
        "source_url": "https://lmis.nerdcportals.com.ng/sss_1/necurrdc/17.pdf",
        "local_pdf": "nerdc-crs-ss1.pdf", "topics": 21, "objectives": 74,
    },
    "NERDC-NIGERIANHISTORY-SS1-curriculum.pdf": {
        "name": "Nigerian History", "code": "NH", "slug": "nigerian-history",
        "source_url": "https://lmis.nerdcportals.com.ng/sss_1/necurrdc/15.pdf",
        "local_pdf": "nerdc-nigerian-history-ss1.pdf", "topics": 10, "objectives": 32,
    },
}
HEADER_PATTERNS = {
    "objectives": r"OBJECTIVES",
    "content": r"KNOWLEDGE\s+AND",
    "key": r"KEY\s+COMPETENCIES",
    "activity": r"^\s*LEARNING\s+ACTIVIT",
    "teaching": r"^\s*TEACHING",
    "evaluation": r"^\s*EVALUATION",
}

def read_rows(path: Path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))

def sha256(path: Path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()

def header_x(page, pattern):
    found = []
    for block in page.get_text("blocks"):
        x0, y0, x1, y1, value, *_ = block
        if 100 <= y0 < 145 and re.search(pattern, value, re.I):
            found.append(x0)
    return min(found) if found else None

def header_templates(document):
    templates = []
    for page in document:
        values = {key: header_x(page, pattern) for key, pattern in HEADER_PATTERNS.items()}
        if all(value is not None for value in values.values()):
            templates.append((page.number, values))
    if not templates:
        raise ValueError("No complete source table-header template found")
    return templates

def bounds_for(page, templates):
    values = {key: header_x(page, pattern) for key, pattern in HEADER_PATTERNS.items()}
    nearest = min(templates, key=lambda item: abs(item[0] - page.number))[1]
    values = {key: value if value is not None else nearest[key] for key, value in values.items()}
    return {
        "objectives": (values["objectives"] - 40, values["content"] - 30),
        "content": (values["content"] - 40, values["key"] - 30),
        "key": (values["key"] - 30, values["activity"] - 30),
        "activity": (values["activity"] - 50, values["teaching"] - 30),
        "resources": (values["teaching"] - 30, values["evaluation"] - 30),
        "evaluation": (values["evaluation"] - 30, page.rect.width),
    }

def column_text(page, column_bounds, objective_lead_in=False):
    left, right = column_bounds
    selected = []
    for block in page.get_text("blocks"):
        x0, y0, x1, y1, value, *_ = block
        if not value.strip():
            continue
        lead = objective_lead_in and re.search(
            r"Students\s+should\s+be\s+able\s+to", value, re.I
        )
        if y0 <= 140 and not lead:
            continue
        if left <= x0 < right or lead:
            value = value.strip()
            if re.fullmatch(r"\d+", value):
                continue
            normalized = re.sub(r"\s+", " ", value).strip().upper()
            if normalized in {
                "SKILLS", "AND VALUES", "KEY COMPETENCIES AND VALUES",
                "LEARNING ACTIVITIES", "TEACHING AND LEARNING RESOURCES",
                "EVALUATION GUIDE", "GUIDE",
            }:
                continue
            selected.append((y0, x0, value))
    return "\n".join(value for _, _, value in sorted(selected))

def parse_objectives(text):
    lead = re.search(r"Students\s+should\s+be\s+able\s+to\s*:", text, re.I)
    if not lead:
        raise ValueError("Source performance-objective lead-in not found")
    tail = re.sub(r"\s+", " ", text[lead.end():]).strip()
    markers = list(re.finditer(r"(?<!\d)(\d{1,2})\s*\.\s*", tail))
    results = []
    for index, marker in enumerate(markers):
        end = markers[index + 1].start() if index + 1 < len(markers) else len(tail)
        value = tail[marker.end():end].strip(" ;,.")
        if value:
            results.append((int(marker.group(1)), value))
    return results

def header_value(page, label):
    if label.lower() == "learning outcome":
        pattern = r"Learning Outcome"
    elif label.lower() == "focal competence":
        pattern = r"Focal Competenc(?:e|y)"
    else:
        pattern = re.escape(label)
    match = re.search(pattern + r"\s*:?\s*([^\n]+)", page.get_text("text"), re.I)
    return match.group(1).strip() if match else ""

def slug(text):
    text = text.replace("’", "").replace("'", "")
    text = unicodedata.normalize("NFKD", text)
    text = "".join(char for char in text if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")

def teacher_activity(subject, title):
    key = title.lower()
    if subject == "Islamic Studies":
        if any(word in key for word in ["qur", "hadith", "recitation"]):
            return ("Use a school-approved Qur’anic or Hadith text and translation. Learners identify the passage reference, key ideas and context, then explain how the source is interpreted in the curriculum. Recitation or oral participation should follow school policy and must not require personal belief disclosure.", "A referenced text-analysis sheet and short explanation of context and meaning.")
        if any(word in key for word in ["marriage", "divorce", "iddah", "talaq", "family"]):
            return ("Analyse a fictional, age-appropriate case study using the concepts and source references in the curriculum. Do not ask learners to disclose family circumstances or role-play personal marital events.", "A case-study response that identifies relevant principles and supporting source references.")
        if any(word in key for word in ["history", "west africa", "caliphate", "empire"]):
            return ("Build a timeline and map of the historical developments studied. Learners distinguish the source account, chronology and interpretation, and compare more than one teacher-approved reference.", "A labelled timeline/map and source comparison.")
        if any(word in key for word in ["financial", "management", "entrepreneur", "business"]):
            return ("Apply the curriculum principles to a fictional household or small-business scenario. Learners explain decisions and their ethical basis without using personal family or financial information.", "A written scenario analysis and decision rationale.")
        if "communication" in key or "dialogue" in key:
            return ("Practise respectful communication through a fictional classroom scenario. Learners identify listening, clarity, courtesy and conflict-resolution choices.", "A dialogue script and reflection on communication choices.")
        return ("Create a concept map from the prescribed text and teacher-approved references. Learners explain key terms, source evidence and the curriculum's ethical or historical significance.", "A concept map with references and a short explanation.")
    if subject == "Christian Religious Studies":
        if any(word in key for word in ["jesus", "christ", "gospel", "parable", "miracle", "resurrection"]):
            return ("Study the relevant Bible passage in context using a school-approved translation. Learners identify the narrative, key ideas and the curriculum's interpretation, then support responses with passage references.", "A passage-analysis sheet and contextual explanation.")
        if any(word in key for word in ["love", "forgiveness", "charity", "impartiality", "service"]):
            return ("Discuss a fictional ethical scenario connected to the topic. Learners compare possible responses with the biblical passages and values identified in the curriculum.", "A reasoned case-study response with passage references.")
        if any(word in key for word in ["history", "church", "mission", "reformation"]):
            return ("Create a timeline and annotated map of the historical developments studied. Compare accounts from teacher-approved sources and distinguish chronology from interpretation.", "A labelled timeline/map and source comparison.")
        return ("Use guided Bible passage analysis and a concept map to identify the topic's main ideas, textual evidence and significance.", "A referenced passage-analysis sheet and concept map.")
    if any(word in key for word in ["slave", "slavery", "trans-atlantic"]):
        return ("Use carefully selected, age-appropriate historical sources to examine causes, routes, experiences, abolition and legacies. Do not stage enslavement role-plays or use graphic imagery; facilitate a respectful, evidence-based discussion.", "A source-analysis response and annotated trade-route map.")
    if any(word in key for word in ["origin", "people", "migration", "hausa", "yoruba", "igbo"]):
        return ("Compare oral traditions, archaeological evidence, written accounts and maps. Learners distinguish community traditions from claims supported by multiple historical sources and avoid presenting one origin narrative as the only account.", "A source comparison chart and annotated map.")
    if any(word in key for word in ["empire", "kingdom", "zazzau", "oyo", "benin", "kanem"]):
        return ("Create a timeline and map showing the state studied. Analyse its political organisation, economy and relationships using at least two teacher-approved historical sources.", "A labelled map, timeline and short evidence-based account.")
    if any(word in key for word in ["ecology", "agricultural", "environment"]):
        return ("Use a map of Nigeria to identify ecological zones and connect environmental features with crops and livelihoods. Learners explain how environment shapes, but does not determine, human activity.", "An annotated map and comparison chart.")
    return ("Analyse a map, timeline or teacher-approved historical source. Learners identify evidence, compare interpretations and explain the topic's significance to Nigerian history.", "A source-based written response with a map or timeline where relevant.")

def write_csv(path, headers, rows):
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(headers)
        writer.writerows(rows)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path("."))
    parser.add_argument("--output-root", required=True, type=Path)
    args = parser.parse_args()
    manifest = read_rows(args.repo_root / MANIFEST_PATH)
    index = read_rows(args.repo_root / INDEX_PATH)
    total_topics = total_objectives = 0

    for filename, config in SUBJECTS.items():
        source = next((row for row in manifest if row["filename"] == filename), None)
        if not source:
            raise SystemExit(f"Source manifest row missing: {filename}")
        pdf = args.source_dir / config["local_pdf"]
        if pdf.stat().st_size != int(source["bytes"]) or sha256(pdf) != source["sha256"]:
            raise SystemExit(f"Source fingerprint mismatch: {filename}")
        document = fitz.open(pdf)
        if len(document) != int(source["pages"]):
            raise SystemExit(f"Page-count mismatch: {filename}")
        topics = [row for row in index if row["filename"] == filename]
        topics.sort(key=lambda row: int(row["actual_pdf_page"]))
        if len(topics) != config["topics"]:
            raise SystemExit(f"Expected {config['topics']} topics for {config['name']}; found {len(topics)}")
        templates = header_templates(document)
        out = args.output_root / f"{config['slug']}-nerdc-2025"
        lesson_dir = out / "lessons"
        lesson_dir.mkdir(parents=True, exist_ok=True)
        topic_rows, objective_rows, alignment_rows, assessment_sections = [], [], [], []

        for number, row in enumerate(topics, 1):
            printed = int(row["printed_page_number"])
            physical = int(row["actual_pdf_page"])
            end_printed = int(topics[number]["printed_page_number"]) - 1 if number < len(topics) else max(int(t["printed_page_number"]) for t in topics)
            end_physical = physical + (end_printed - printed)
            if physical < 1 or end_physical > len(document):
                raise SystemExit(f"Invalid source page range: {config['name']} topic {number}")
            page = document[physical - 1]
            pages = [document[p - 1] for p in range(physical, end_physical + 1)]
            bounds = bounds_for(page, templates)
            objective_text = "\n".join(column_text(p, bounds["objectives"], True) for p in pages)
            objectives = parse_objectives(objective_text)
            if not objectives:
                raise SystemExit(f"No objectives: {config['name']} topic {number} {row['topic']}")
            columns = {
                name: "\n\n".join(column_text(p, bounds[name]) for p in pages).strip()
                for name in ["content", "key", "activity", "resources", "evaluation"]
            }
            outcome = header_value(page, "learning outcome") or row["learning_outcome"]
            focal = header_value(page, "focal competence") or "No separate focal competence heading on this page; refer to the source learning outcome and objectives."
            title, theme, toc_theme = row["topic"], row["topic_page_theme"], row["toc_theme"]
            topic_id = f"SS1-{config['code']}-NERDC25-T{number:02d}"
            topic_rows.append([
                topic_id, "SS1", config["name"], "October 2025", number, title,
                theme, toc_theme, outcome, printed, end_printed, physical,
                end_physical, row["topic_title_review_status"]
            ])
            for objective_number, objective in objectives:
                objective_rows.append([
                    f"{topic_id}-OBJ{objective_number:02d}", "SS1", config["name"],
                    "October 2025", number, title, theme, objective,
                    "NERDC_SOURCE_TEXT_EXTRACTION_PENDING_VISUAL_QA",
                    printed, physical, "pending_visual_and_subject_lead_review"
                ])
            activity, evidence = teacher_activity(config["name"], title)
            lines = [
                f"# SS1 {config['name']} — Topic {number}: {title}", "",
                f"**Theme in topic page:** {theme}  ",
                f"**Theme in table of contents:** {toc_theme}  ",
                f"**Source locator:** October 2025 NERDC {config['name']} SS1, printed pp. {printed}–{end_printed}; physical PDF pp. {physical}–{end_physical}.  ",
                "**School term/week:** Not assigned; the NERDC source does not specify term/week allocation.  ",
                "**Review status:** Draft; topic-title review, full visual source check and subject-lead approval pending.", "",
                "## NERDC learning outcome", "", outcome, "",
                "## NERDC focal competence", "", focal, "",
                "## Source performance objectives", ""
            ]
            lines += [f"{i}. {value}" for i, value in objectives]
            lines += [
                "", "## NERDC knowledge and skills", "",
                columns["content"] or "No separate text extracted; inspect the rendered source page.",
                "", "## NERDC key competencies and values", "",
                columns["key"] or "No separate text extracted; inspect the rendered source page.",
                "", "## NERDC learning activities", "",
                columns["activity"] or "No separate text extracted; inspect the rendered source page.",
                "", "## NERDC teaching and learning resources", "",
                columns["resources"] or "No separate text extracted; inspect the rendered source page.",
                "", "## NERDC evaluation guide", "",
                columns["evaluation"] or "No separate evaluation text extracted; use the source objectives and confirm with the subject lead.",
                "", "## Suggested learning sequence (teacher-authored draft)", "",
                "1. Introduce the topic using the source learning outcome and teacher-approved references.",
                f"2. {activity}",
                "3. Learners explain their reasoning and connect evidence to the source performance objectives.",
                "", "## Assessment and evidence", "",
                "Use the source objectives and NERDC evaluation guide above as assessment criteria. " + evidence,
                "", "## Respectful, inclusive and safe teaching", "",
                "- Do not require learners to disclose personal religious beliefs, family circumstances or private experiences.",
                "- In Islamic Studies and Christian Religious Studies, present doctrinal claims as teachings within the relevant tradition; use school-approved texts/translations and respect differences in interpretation.",
                "- In Nigerian History, distinguish oral tradition, archaeological evidence and written accounts; avoid ethnic stereotypes and acknowledge contested historical interpretations.",
                "- Treat the trans-Atlantic slave trade and related histories sensitively. Do not stage enslavement role-plays or use graphic imagery.",
                "- Credit sources and use age-appropriate, teacher-approved learning resources.",
                "", "## Source and review notes", "",
                f"- Official NERDC PDF: {config['source_url']}",
                f"- Source SHA-256: {source['sha256']}",
                f"- Topic-title review status in source index: {row['topic_title_review_status']}",
                "- Source text and table columns were extracted from the PDF text layer; verify against rendered page images before approval.",
                "- No school term/week, teacher assignment or student release is inferred."
            ]
            (lesson_dir / f"{number:02d}-{slug(title)}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
            assessment_sections.append(
                f"## Topic {number} — {title}\n\n" + "\n".join(f"- {value}" for _, value in objectives)
            )
            alignment_rows.append([
                "SS1", config["name"], "October 2025", number, title, theme, toc_theme,
                printed, end_printed, physical, end_physical, "NOT_SPECIFIED",
                "NOT_ASSIGNED", "NOT_ASSIGNED", "NOT_CONFIRMED", "NERDC_TOPIC_ONLY"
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
            f"# SS1 {config['name']} — objective-aligned assessment bank\n\n"
            "Turn each source performance objective into a suitable written, oral, textual, map, timeline or case-study assessment. Local mark allocations and accommodations require subject-lead approval.\n\n"
            + "\n\n".join(assessment_sections) + "\n", encoding="utf-8")
        (out / "VALIDATION.md").write_text(
            f"# SS1 {config['name']} package validation\n\n"
            f"- Source PDF: {filename}\n- PDF bytes: {source['bytes']}\n- SHA-256: {source['sha256']}\n- PDF pages: {len(document)}\n"
            f"- NERDC topics indexed: {len(topics)}\n- Performance objectives extracted: {len(objective_rows)}\n- Lesson drafts: {len(topics)}\n"
            "- Source columns included: Knowledge/Skills, Key Competencies/Values, Learning Activities, Teaching/Learning Resources and Evaluation Guide (where separately present).\n"
            "- NERDC term allocation: NOT_SPECIFIED; school term/week not assigned.\n"
            "- School offering and teacher availability: not confirmed.\n"
            "- Full page-image verification, subject-lead review and local assessment approval: pending.\n"
            "- No production import, database write, migration, deployment or student-facing release.\n",
            encoding="utf-8")
        total_topics += len(topics)
        total_objectives += len(objective_rows)
        print(f"{config['name']}: {len(topics)} topics, {len(objective_rows)} objectives.")

    if total_topics != 52 or total_objectives != 188:
        raise SystemExit(f"Aggregate mismatch: {total_topics} topics, {total_objectives} objectives")
    print(f"Generated {total_topics} lessons and {total_objectives} objectives across three subjects.")

if __name__ == "__main__":
    main()
