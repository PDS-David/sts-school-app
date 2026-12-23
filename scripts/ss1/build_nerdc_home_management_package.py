#!/usr/bin/env python3
"""Build source-backed SS1 Home Management topic lessons and registers from the pinned NERDC PDF."""
from __future__ import annotations
import argparse, csv, hashlib, re
from pathlib import Path
import fitz

SOURCE_URL = "https://lmis.nerdcportals.com.ng/sss_1/necurrdc/27.pdf"
EXPECTED_BYTES = 2348702
EXPECTED_SHA256 = "579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633"
EXPECTED_PAGES = 60
TOPICS = [
("Principles of Home Management","Meaning and Importance of Home Management",1),
("Principles of Home Management","Motivation for Home Management I",3),
("Principles of Home Management","Motivation for Home Management II",5),
("Principles of Home Management","Family Resources",7),
("Family Living","Family Life Cycle",9),("Family Living","Family Needs",10),
("Family Living","Family Relationship",11),("Family Living","Family Crisis",13),
("Family Living","Family Values",14),("Family Living","Communication in the Family",15),
("Family Living","Decision Making",16),("Family Living","Conflicts Resolution in the Family",17),
("Feeding the Family","Food Nutrients",18),("Feeding the Family","Nutritional Needs of Family Members",19),
("Feeding the Family","Meal Planning",20),("Feeding the Family","Cooking Equipment, Utensils and Table Ware",21),
("Feeding the Family","Cooking Terms and Techniques/Methods",22),
("Clothing the Family","Meaning, Types and Functions of Clothing",23),
("Clothing the Family","Household Linen",24),("Clothing the Family","Textiles I",25),
("Clothing the Family","Textiles II",27),("Clothing the Family","Fabric Construction",28),
("Clothing the Family","Wardrobe Planning",30),
("Housing the Family","Family House",32),("Housing the Family","Choosing Family House",33),
("Housing the Family","Setting Up a Home",34),
("Entrepreneur","Concept of Entrepreneurship",35),("Entrepreneur","Concept of Money",36),
("Entrepreneur","Business Start-up in Textiles",37),("Entrepreneur","Career Opportunities in Home Management",38),
("Entrepreneur","Enterprise Skills in Home Management",39),("Entrepreneur","Entrepreneurial Skills in Home Management",40),
("Entrepreneur","Record Keeping in the Home-based Business",41),
("Entrepreneur","Marketing Textiles Products (Goods and Services)",42),
("Consumer Education","Consumer Education",43),
("Consumer Education","Rights and Responsibilities of the Consumer",44),
("Consumer Education","Consumer Information",45),
("Consumer Education","Problem-Solving, Resilience and Adaptability Skills in Home Management",46),
]
def digest(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""): h.update(block)
    return h.hexdigest()
def column_blocks(page,xmax,xmin=0):
    found=[]
    for block in page.get_text("blocks"):
        x0,y0,x1,y1,value,*_=block
        if xmin<=x0<xmax and y0>100 and value.strip(): found.append((y0,x0,value.strip()))
    return [value for _,_,value in sorted(found)]
def objectives_for(page,printed):
    text=" ".join(column_blocks(page,220))
    match=re.search(r"Students\s+should\s+be\s+able\s+to\s*:",text,re.I)
    if not match: raise ValueError(f"Objective column not found on printed page {printed}")
    tail=re.sub(r"\s+"," ",text[match.end():]).strip()
    marks=list(re.finditer(r"(?<!\d)(\d{1,2})\s*\.\s*",tail))
    out=[]
    for i,m in enumerate(marks):
        end=marks[i+1].start() if i+1<len(marks) else len(tail)
        value=tail[m.end():end].strip(" ;,.")
        value=re.sub(rf"\s+{printed}$","",value).strip(" ;,.")
        if value: out.append((int(m.group(1)),value))
    corrections={
      (7,5):"develop a simple family budget to demonstrate how to manage financial resources effectively",
      (25,6):"embark on a field trip to a local textile manufacturer, weaving center, or dry-cleaning center to obtain more physical practical skills and an understanding of the textile industry",
      (30,6):"describe the appropriate care and maintenance required for different types of clothing",
    }
    return [(n,corrections.get((printed,n),v)) for n,v in out]
def header_value(page,label):
    pattern = r"Learning Outcomes?\s*:?" if label.lower() == "learning outcome" else rf"{re.escape(label)}\s*:?"
    m=re.search(pattern + r"\s*([^\n]+)",page.get_text("text"),re.I)
    return m.group(1).strip() if m else "Not separately stated on this page"
def clean_column(page,xmin,xmax):
    values=[]
    for value in column_blocks(page,xmax,xmin):
        value=value.strip()
        if not value or re.fullmatch(r"\d+",value): continue
        normalized = re.sub(r"\s+", " ", value).strip()
        if re.fullmatch(r"(CONTENT|CONTENT[- ]KNOWLEDGE(?: AND)?|KNOWLEDGE AND SKILLS|SKILLS|KEY|KEY COMPETENCES|KEY COMPETENCIES|COMPETENCES|COMPETENCIES|AND VALUES|LEARNING|LEARNING ACTIVITY|LEARNING ACTIVITIES|LEARNING RESOURCES|ACTIVITY|RESOURCES|TEACHING|TEACHING AND|TEACHING AND LEARNING RESOURCES|EVALUATION|EVALUATION GUIDE|GUIDE)",normalized,re.I): continue
        values.append(value)
    return values
def slug(value): return re.sub(r"[^a-z0-9]+","-",value.lower()).strip("-")
def activity(theme,title):
    key=(theme+" "+title).lower()
    if any(x in key for x in ["food","nutrient","meal","cooking"]):
        return ("Use fictional household profiles and teacher-approved food examples. Learners classify, compare or plan the relevant nutrition task in groups; practical cooking or equipment demonstrations require direct teacher supervision and prior safety checks.",
                "Learners submit a labelled food/nutrient chart, menu or equipment/method comparison and explain their choices.")
    if any(x in key for x in ["textile","fabric","clothing","linen","wardrobe"]):
        return ("Use clean teacher-provided fabric/clothing samples, labels, diagrams or pattern examples. Learners inspect, classify, sketch or practise the specified textile skill using age-appropriate tools under supervision.",
                "Learners submit a labelled swatch/garment-care chart, design, sample or practical-skills record. Sharp tools, irons, dyes and machines require teacher supervision.")
    if any(x in key for x in ["house","housing","resources","money","record keeping","marketing","entrepreneur","career","enterprise","consumer"]):
        return ("Work with a fictional household or small-business case study. Learners identify relevant needs, resources, options, costs, records or consumer information, then prepare a simple diagram, plan, budget or recommendation using sample data only.",
                "Learners submit the case-study response, annotated plan or sample record and justify their decisions. Do not collect private family, bank or financial information.")
    return ("Use a fictional family scenario, short reading or teacher-approved visual. Learners identify key concepts, discuss alternatives, practise the relevant communication/decision/problem-solving skill and report their conclusions.",
            "Learners submit a short written response, labelled diagram, group presentation or role-play reflection. Personal family experiences are optional and must not be required.")
def write_csv(path,headers,rows):
    with path.open("w",encoding="utf-8",newline="") as f:
        w=csv.writer(f);w.writerow(headers);w.writerows(rows)
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--pdf",required=True,type=Path);p.add_argument("--output-dir",required=True,type=Path)
    args=p.parse_args();pdf=args.pdf
    if pdf.stat().st_size!=EXPECTED_BYTES: raise SystemExit(f"Unexpected PDF byte size: {pdf.stat().st_size}")
    actual=digest(pdf)
    if actual!=EXPECTED_SHA256: raise SystemExit(f"NERDC PDF SHA-256 mismatch: {actual}")
    doc=fitz.open(pdf)
    if len(doc)!=EXPECTED_PAGES: raise SystemExit(f"Expected {EXPECTED_PAGES} PDF pages; got {len(doc)}")
    out=args.output_dir; lessons=out/"lessons";lessons.mkdir(parents=True,exist_ok=True)
    topics=[];objectives=[];align=[];assess=[]
    for n,(theme,title,printed) in enumerate(TOPICS,1):
        physical=printed+13;page=doc[physical-1]
        end_printed = TOPICS[n][2]-1 if n < len(TOPICS) else 46
        end_physical = end_printed+13
        topic_pages = [doc[p+12] for p in range(printed,end_printed+1)]
        objs=objectives_for(page,printed)
        if not objs: raise SystemExit(f"No objectives extracted for topic {n}: {title}")
        tid=f"SS1-HM-NERDC25-T{n:02d}"
        topics.append([tid,"SS1","Home Management","October 2025",n,theme,title,printed,end_printed,physical,end_physical,"NERDC_SOURCE"])
        source_content = "\n\n".join("\n".join(clean_column(pg,220,335)) for pg in topic_pages).strip()
        source_key = "\n\n".join("\n".join(clean_column(pg,335,445)) for pg in topic_pages).strip()
        source_activities = "\n\n".join("\n".join(clean_column(pg,445,565)) for pg in topic_pages).strip()
        source_resources = "\n\n".join("\n".join(clean_column(pg,565,690)) for pg in topic_pages).strip()
        source_evaluation = "\n\n".join("\n".join(clean_column(pg,690,830)) for pg in topic_pages).strip()
        for oid,objective in objs:
            objectives.append([f"{tid}-OBJ{oid:02d}","SS1","Home Management","October 2025",n,theme,title,objective,"NERDC_SOURCE_TEXT_EXTRACTION_PENDING_VISUAL_QA",printed,physical,"pending_visual_and_subject_lead_review"])
        outcome=header_value(page,"Learning outcome");competence=header_value(page,"Focal competence")
        act,evidence=activity(theme,title)
        lines=[f"# SS1 Home Management — Topic {n}: {title}","",
          f"**Theme:** {theme}  ",f"**Source locator:** October 2025 NERDC SS1 Home Management, printed pp. {printed}–{end_printed}; physical PDF pp. {physical}–{end_physical}.  ",
          "**School term/week:** Not assigned; the NERDC source does not specify term/week allocation.  ",
          "**Review status:** Draft; visual source check and subject-lead approval pending.","",
          "## NERDC learning outcome","",outcome,"","## Focal competence","",competence,"",
          "## Source performance objectives",""]
        lines += [f"{i}. {v}" for i,v in objs]
        lines += ["","## NERDC knowledge and skills (source text extraction)","",
          source_content or "No text extracted from this column; inspect the rendered source page.",
          "","## NERDC key competencies and values","",
          source_key or "No text extracted from this column; inspect the rendered source page.",
          "","## NERDC learning activity (source text extraction)","",
          source_activities or "No text extracted from this column; inspect the rendered source page.",
          "","## NERDC teaching and learning resources","",
          source_resources or "No text extracted from this column; inspect the rendered source page.",
          "","## NERDC evaluation guide (source text extraction)","",
          source_evaluation or "No text extracted from this column; inspect the rendered source page.",
          "","## Suggested learning sequence (teacher-authored draft)","",
          "1. Introduce the topic using a short teacher explanation and a familiar, fictional example.",
          f"2. {act}",
          "3. Learners compare their work with the stated performance objectives and correct misconceptions using the source page.",
          "","## Assessment and evidence","",
          "Use the source performance objectives above as the assessment criteria. "+evidence,
          "","## Safety, inclusion and privacy","",
          "- Use fictional case studies; do not require disclosure of personal family circumstances or household finances.",
          "- Provide accessible alternatives to oral, written or practical participation where needed.",
          "- Practical work involving food, heat, chemicals, sharp tools, sewing equipment or electrical appliances requires teacher supervision and a school safety check.",
          "","## Source and review notes","",
          f"- Official NERDC PDF: {SOURCE_URL}",f"- SHA-256: {actual}",
          "- Objective wording was extracted from the PDF text layer; verify against the rendered page image before approving.",
          "- No school term/week, teacher assignment or student release is inferred."]
        (lessons/f"{n:02d}-{slug(title)}.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
        assess.append(f"## Topic {n} — {title}\n\n"+"\n".join(f"- {v}" for _,v in objs))
        align.append(["SS1","Home Management","October 2025",n,theme,title,printed,end_printed,physical,end_physical,"NOT_SPECIFIED","NOT_ASSIGNED","NOT_ASSIGNED","NOT_CONFIRMED","NERDC_TOPIC_ONLY"])
    write_csv(out/"SOURCE_TOPIC_INDEX.csv",["topic_id","class_name","subject","source_edition","nerdc_topic_number","theme","topic_name","official_printed_page_start","official_printed_page_end","physical_pdf_page_start","physical_pdf_page_end","source_origin"],topics)
    write_csv(out/"OBJECTIVE_REGISTER.csv",["objective_id","class_name","subject","source_edition","nerdc_topic_number","theme","topic_name","source_performance_objective_text","source_origin","official_printed_page","physical_pdf_page","review_status"],objectives)
    write_csv(out/"TOPIC_ALIGNMENT.csv",["class_name","subject","source_edition","nerdc_topic_number","theme","topic_name","official_printed_page_start","official_printed_page_end","physical_pdf_page_start","physical_pdf_page_end","nerdc_term_allocation","school_term","school_week","school_offering_status","alignment_status"],align)
    (out/"ASSESSMENT_OBJECTIVE_BANK.md").write_text("# SS1 Home Management — objective-aligned assessment bank\n\nDraft prompts: turn each source performance objective into a written, oral, diagrammatic or supervised practical assessment. Mark allocations and accommodations require subject-lead approval.\n\n"+"\n\n".join(assess)+"\n",encoding="utf-8")
    (out/"VALIDATION.md").write_text("# SS1 Home Management package validation\n\n"
      f"- Official PDF bytes: {pdf.stat().st_size}\n- SHA-256: {actual}\n- PDF pages: {len(doc)}\n"
      f"- NERDC topics indexed: {len(TOPICS)}\n- Performance objectives extracted: {len(objectives)}\n"
      f"- Individual lesson drafts: {len(TOPICS)}\n- Alignment rows: {len(align)}\n"
      "- Term/week assignment: none; NERDC does not specify one in this source.\n"
      "- School offering and teacher availability: not confirmed.\n"
      "- Objective text visual QA and subject-lead approval: pending.\n"
      "- Practical safety review and local assessment approval: pending.\n"
      "- No production import, database write, migration, deployment or student release.\n",encoding="utf-8")
    print(f"Generated {len(TOPICS)} lessons, {len(objectives)} objectives and {len(align)} alignment rows.")
if __name__=="__main__": main()
