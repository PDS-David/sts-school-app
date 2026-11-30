# NERDC Primary 1–6 Curriculum Alignment and Gap-Closure Plan

**Decision date:** 2026-11-30  
**Scope:** Primary 1–6, all three school terms, first student release  
**Status:** Revised NERDC framework verified; individual official grade/subject PDFs are discoverable and some are fully indexed, but the complete Primary 1–6 subject corpus is not yet retrieved and verified.  
**Branch:** `curriculum/nerdc-primary-alignment-20261130`

## Binding owner instruction

The first Primary student release must conform **exactly to the latest applicable NERDC-approved revised Basic Education Curriculum** for Primary 1–6.

This instruction supersedes the earlier 30 November 2026 decision that treated all 11 legacy school subjects as separate compulsory subjects in every Primary class. The older subject list is historical school metadata, not the new national compliance standard.

**All old subject names and topic labels must be normalized to the exact NERDC subject, theme and topic nomenclature.** Do not leave obsolete legacy subject names as separate student-facing subjects. Do not simply rename a legacy subject while retaining content that does not match the NERDC scope, sequence, content details and learning outcomes.

For every old topic:
1. identify its actual learning content;
2. locate the corresponding NERDC grade-level subject, theme, topic/content detail and learning outcome;
3. if it is an exact or valid curriculum match, move/relabel it under the NERDC nomenclature and preserve source provenance;
4. if it is only a partial match, split/adapt it only where the NERDC source supports that adaptation and retain an explicit mapping record;
5. if it is out of scope, duplicate, wrongly graded or unsupported, do not count it as NERDC coverage; retain it only in the historical archive and mark it retired/unmapped;
6. if NERDC requires content absent from the school archive, source it from the official NERDC curriculum and prepare the missing content from that authoritative source.

No legacy subject may be retained as a separate student-facing supplementary subject merely to avoid remapping. The delivered academic structure must use the applicable NERDC subjects. Historical school source files remain unchanged in the archive.

## Official NERDC / Federal Ministry evidence

1. NERDC's official revised curriculum landing page links separate Primary 1, 2, 3, 4, 5 and 6 curriculum packages:
   - https://nerdc.gov.ng/content_manager/new_curriculum_home.html
2. NERDC's 2025 special notice identifies the authentic approved subject offerings and warns against unauthentic lists:
   - https://nerdc.org.ng/eCurriculum/Doc/NERDC-approved-subjects-notice.pdf
   - https://nerdc.gov.ng/content_manager/Press%20Release%20On%20New%20FG%20Curriculum.pdf
3. The Federal Ministry of Education's 2026 National Operational Guidelines reproduce the approved subject offerings:
   - https://education.gov.ng/wp-content/uploads/2026/11/FME-APPROVED-GUIDELINES.pdf
4. NERDC's older public curriculum pages show legacy grouped curricula; they are useful historical/reference sources but must not override the new revised grade-level packages:
   - https://nerdc.gov.ng/content_manager/pri1-3.html
   - https://nerdc.gov.ng/content_manager/pri4-6.html
5. NERDC's e-Curriculum portal describes consolidation of related UBE subjects (for example, Home Economics and Agriculture into Pre-Vocational Studies):
   - https://nerdc.org.ng/Index.aspx
   - The portal's older subject-structure pages can conflict with the 2025 approved-subject notice; use the dated 2025/2026 official revised curriculum evidence as authority and record such conflicts rather than blending versions.

## Approved subject offerings

### Primary 1–3

NERDC's approved list gives a minimum of 9 and maximum of 10 subjects:

1. English Studies
2. Mathematics
3. Nigerian Languages (one Nigerian Language)
4. Basic Science
5. Physical & Health Education
6. CRS (Christian pupils only) / Islamic Studies (Muslim pupils only)
7. Nigerian History
8. Social and Citizenship Studies
9. Cultural & Creative Arts (CCA)
10. Arabic Language (optional)

### Primary 4–6

NERDC's approved list gives a minimum of 11 and maximum of 13 subjects:

1. English Studies
2. Mathematics
3. Nigerian Languages (one Nigerian Language)
4. Basic Science and Technology
5. Physical & Health Education
6. Basic Digital Literacy
7. CRS (Christian pupils only) / Islamic Studies (Muslim pupils only)
8. Nigerian History
9. Social and Citizenship Studies
10. Cultural & Creative Arts (CCA)
11. Pre-vocational Studies
12. French (optional)
13. Arabic Language (optional)

CRS and Islamic Studies are alternative religious-study pathways for the relevant pupils, not a requirement for every pupil to take both. Optional subjects must be recorded as optional and included only where the school offers them. Owner-confirmed choices (2026-11-30): offer Yoruba, Igbo and Hausa as Nigerian-language subject choices, with one selected per pupil; provide both CRS and Islamic Studies as the relevant pupil-selected religious-study pathways; provide Arabic and French as optional subjects wherever the applicable class-level NERDC offering permits them. Arabic is listed as optional for Primary 1–3 and Primary 4–6; French is listed as optional for Primary 4–6. Do not add French to Primary 1–3 unless a later applicable NERDC document authorizes it. Subject selection is per pupil; an unselected optional or alternative religious pathway is not a gap for that pupil.

## Legacy-to-NERDC normalization map (initial hypotheses; verify against grade-level package)

| Legacy subject label | NERDC student-facing destination | Normalization requirement |
|---|---|---|
| Agricultural Science | Pre-vocational Studies, where the relevant P4–6 NERDC content places it | Move only matching agricultural topics into the exact NERDC theme/topic; do not create standalone Agricultural Science |
| Home Economics | Pre-vocational Studies, where specified | Same rule; preserve strands/content details under exact NERDC structure |
| Basic Technology | Basic Science and Technology (P4–6), only where its content matches | Reclassify supported topics; do not create a standalone subject |
| Basic Science | Basic Science (P1–3); Basic Science and Technology (P4–6) | Apply grade boundary and exact topic sequence |
| Civic Education | Social and Citizenship Studies, where the revised curriculum places the relevant content | Re-tag by actual content, not title alone |
| Social Studies | Social and Citizenship Studies, where the revised curriculum places the relevant content | Re-tag by actual content, not title alone |
| Computer Studies / ICT | Basic Digital Literacy (P4–6), where the revised curriculum places the content | Verify exact digital literacy outcomes; no automatic title substitution |
| English Language | English Studies | Normalize subject label and exact theme/topic wording |
| Mathematics | Mathematics | Retain only exact grade-level topic match and correct sequence |
| Yoruba / Igbo / Hausa | Nigerian Languages (one selected language per pupil) | Offer all three choices; verify each language against its official grade-level curriculum |
| PHE / Physical Education / Health Education | Physical & Health Education | Reconcile strands and outcomes under the exact subject |
| CCA / Cultural Arts / Music / Fine Art | Cultural & Creative Arts | Map each component to the correct NERDC strand/topic |

This is a controlled mapping worklist, **not** permission to assume every legacy topic fits. The official Primary 1–6 curriculum package is the deciding evidence for exact subject, theme, topic, content detail, learning outcome and grade placement.

## AI-assisted content delivery and language support

The repository already contains a reusable AI curriculum lesson generator at `backend/src/services/curriculumLessonGenerator.ts`, backed by the shared model utility in `backend/src/utils/ai.ts`. The generator accepts server-resolved class, subject, term, approved topic, objectives and approved source material, then validates structured lesson/practice output. The app also has a separate Brainee tutoring route in `backend/src/routes/ai.ts`.

Reuse this existing architecture. Do not build a parallel lesson-generation service or require manual/static translation of every lesson before curriculum coverage can be considered complete.

Required integration work:
- Preserve the canonical NERDC curriculum record and source text in its authoritative language.
- Pass the learner's selected delivery language (English, Yoruba, Igbo or Hausa) into the existing lesson-generation/tutoring prompt through a validated, server-controlled language preference.
- Generate age-appropriate explanations and practice wording in that language while preserving the exact curriculum scope, concepts, outcomes and assessment intent.
- Keep generated translations/renderings separate from the canonical NERDC subject/theme/topic/outcome records and retain the source reference.
- Reuse existing cache/versioning and validation patterns; include delivery language in the cache identity/fingerprint so one language's output is not incorrectly served to another.
- Add targeted tests for all four language choices, invalid language values, scope preservation and cache separation. Use human review for representative Yoruba, Igbo and Hausa outputs before declaring language quality verified.
- Static app navigation/control strings should use the existing app localization approach where available; do not translate the entire curriculum corpus as a separate prerequisite.

**Important implementation status (repository inspection, 2026-11-30):** the existing generator is verified, but its input has no delivery-language field. The student profile screen has no language preference control; the inspected authenticated user model and student table have no persisted learner-language preference; and the repository tree contains no evident centralized mobile localization catalogue. Four-language delivery is therefore a requirement, not an already implemented capability.

The current shared lesson cache fingerprints the full generator input, but its canonical topic cache key is language-neutral (for example, `topic:<id>`). A changed language would therefore overwrite the single cached row for that topic rather than preserve independent language variants. The existing standard topic lesson route returns the generated lesson without persisting it to `topics.summary`; do not reintroduce a shared-summary write for translated output. The deprecated compatibility route does write a summary and must not be used as the implementation path for localized lessons.

Implementation must first establish a persisted, authenticated learner preference (English/Yoruba/Igbo/Hausa), then derive the language server-side for lesson generation. Use a language-specific cache key as well as a context fingerprint that includes language and generator version. Never trust a request-body language value as the saved preference, and never write generated translations back into canonical curriculum records or shared language-neutral topic summaries. App navigation, controls, validation messages and accessibility strings also need an explicit localization solution; translating lesson bodies alone does not satisfy the four-language app requirement.

## Required complete curriculum register

Build a new register from the six current NERDC grade packages. It must include, at minimum:

- class (Primary 1 through Primary 6);
- exact NERDC subject name and applicable subject option/pathway;
- strand/theme;
- exact topic and content details;
- learning objective/outcome/performance expectation;
- official sequence/order;
- source document title, edition/revision date and URL;
- page/section and extraction hash;
- term/pacing allocation and whether it is NERDC-specified or school-planned;
- mapping to old school subject/topic and original source identity, where applicable;
- content review, lesson-generation, assessment and student-delivery status.

Do not assume NERDC divides every topic into the school's three terms. If the official package specifies a sequence but no term boundaries, preserve the official order and create a separate, clearly labelled school pacing plan across three terms. Never invent or imply an official NERDC term assignment.

## Gap-closure rules

1. The denominator is every required NERDC subject and every official grade-level topic/content detail/outcome for Primary 1–6, not the old 11-subject × 6-class table.
2. Every class must be covered. Do not omit a class or defer it from the first student release.
3. Normalize all student-facing subject and topic names to NERDC's exact nomenclature. Preserve old names only in provenance/mapping metadata, never as obsolete student-facing subject labels.
4. Do not count a legacy topic toward coverage unless its content, grade, sequence and learning outcome match the relevant NERDC entry.
5. Fill missing required NERDC content from the official NERDC grade-level curriculum. Do not fabricate or silently reuse a topic from another class/grade.
6. Preserve all original school archive files byte-for-byte; the historical archive's missing-file findings remain true even when a new NERDC source fills the academic requirement.
7. Where source mapping is ambiguous, keep the affected item blocked until resolved against the actual NERDC package.
8. Every new/recovered topic must carry source provenance and review status.
9. Verify lesson generation, assessment generation, student visibility, class/term routing, save/reload, resume and progression for every required subject.
10. No production import, migration, merge or deployment is authorized by this documentation alone.

## NERDC package retrieval findings and current blocker

The NERDC landing page is accessible and lists all six grade packages:
https://nerdc.gov.ng/content_manager/new_curriculum_home.html

The official landing page links to:
- https://lmis.nerdcportals.com.ng/pry_1
- https://lmis.nerdcportals.com.ng/pry_2
- https://lmis.nerdcportals.com.ng/pry_3
- https://lmis.nerdcportals.com.ng/pry_4
- https://lmis.nerdcportals.com.ng/pry_5
- https://lmis.nerdcportals.com.ng/pry_6

The six LMIS grade landing pages were not reliably retrievable in the initial automated attempt (HTTP 403 for Primary 1, 2, 4 and 5; HTTP 404 for Primary 3 and 6). This does **not** mean that all individual curriculum documents are unavailable: direct official PDF URLs are indexed and can be opened independently of the landing pages.

Direct official documents verified so far include:
- Primary 1 Cultural and Creative Arts, September 2025: https://lmis.nerdcportals.com.ng/pry_1/web/12.pdf
- Primary 4 Basic Digital Literacy, September 2025: https://lmis.nerdcportals.com.ng/pry_4/necurrdc/viewer.html?file=14.pdf
- Primary 4 Christian Religious Studies, September 2025: https://lmis.nerdcportals.com.ng/pry_4/web/8.pdf
- Primary 4 Islamic Studies, September 2025: https://lmis.nerdcportals.com.ng/pry_4/web/9.pdf

The Primary 4 Basic Digital Literacy PDF exposes its official themes, topics and learning outcomes, including Basics of Computing, Basics Computer Operation, Online Safety, Basic Computer Programming, Robotics and Artificial Intelligence. These are examples of directly verified revised curriculum content, not a complete six-grade inventory. The PDFs must still be obtained as original files and hash-verified before claiming binary-source integrity.

The NERDC 2025 approved-subject notice and Federal Ministry 2026 operational guidelines remain the authority for subject offerings. NERDC's published implementation approach begins revised curricula at Primary 1 and Primary 4 and advances by cohort as the revised packages are unveiled. Therefore, for every class we must identify the correct edition applicable to its cohort: do not assume the September 2025 revised package is already published for all six grades, and do not substitute an older edition without clearly recording its status and applicability.

**Current honest status:** the revised subject framework is verified; four individual Primary 1/4 official documents have topic registers and SHA-256-verified PDF binaries. The complete Primary 1–6 grade/subject/topic/content/outcome corpus has not been retrieved or extracted. No class is declared NERDC-complete or student-release-ready on this evidence.

## Release acceptance — no missing gaps

A Primary class can be marked complete only when:

- every required NERDC subject for that grade is present using the exact official name;
- every NERDC theme, topic, content detail and learning outcome is represented or explicitly documented as not applicable;
- no old topic is counted unless verified against the exact grade-level NERDC outcome;
- the school's three-term pacing plan covers the full official sequence with no unexplained holes or duplicates;
- all legacy content is normalized, mapped, or excluded with a documented reason;
- source provenance and content review are complete;
- lessons and assessments generate correctly; and
- students can open, complete, save, resume and progress through the material, with automated and representative end-to-end tests passing.

**Release rule:** no Primary class may be omitted from the first student release. Zero missing NERDC-required curriculum coverage is mandatory across Primary 1–6.


## Source-access verification update — 2026-11-30

The official NERDC revised-curriculum landing page was opened and its six Primary class links were verified. It links Primary 1–6 separately to the NERDC LMIS host. The landing page itself does not expose each class package's subject/PDF inventory in its HTML.

The individual class landing routes were then followed directly. At the time of this check, Primary 1, 2, 4 and 5 returned HTTP 403 to the research client; Primary 3 and 6 returned HTTP 404. These are access/fetch outcomes, **not proof that the official curriculum packages do not exist**. Individual September 2025 PDFs remain discoverable through indexing for selected grade/subject combinations, but a complete per-class inventory and binary/hash verification has not yet been achieved.

The NERDC e-Curriculum portal's legacy Subject Listings page is also reachable, but its footer identifies the portal as © 2013–2014 and its Primary lists contain the former subject structure (for example, separate Basic Technology, Information Technology, Civic Education, Security Education, Agriculture and Home Economics). It must not be treated as the revised September 2025 curriculum or used to fill gaps in the new LMIS package. It may be consulted only for historical crosswalk research.

The controlling subject-offering source remains NERDC's signed 8 September 2025 notice, which lists the new Primary 1–3 and Primary 4–6 offerings and states that implementation begins at the entry classes of each three-year cycle as revised curricula are unveiled. The official revised-curriculum home page and subject-offering notice are distinct sources: one identifies grade-package entry points; the other defines approved subject offerings. Neither alone proves that every grade-specific topic PDF has been fully retrieved.

**Current evidence status:** subject-level offering rules are authoritative and verified; complete topic/theme/outcome extraction for all Primary grades remains open. No topics are inferred from the legacy portal, secondary websites or class filenames.


### Independent rollout cross-check (not a substitute curriculum source)

An independent curriculum-rollout tracker updated 13 August 2026 reports that the revised package rollout was materially populated first for Primary 1, Primary 4 and JSS1; it observed only an initial small batch of approximately four Primary 2 core-subject files by late July 2026, with later-class pages appearing before their full subject packages. A separate September 2026 report of the textbook-assessment cycles identifies Primary 2/5 as the second cycle and Primary 3/6 as the third cycle. These reports are consistent with the official NERDC rule that implementation begins at Primary 1 and Primary 4 as entry points, but they are **secondary reporting**, not authority to invent missing curriculum content or to treat a cycle label as proof of a published file.

Operational implication: do not label Primary 2, 3, 5 or 6 fully NERDC-verified merely because NERDC's landing page has a class link. For each required grade/subject, record separately: (1) approved subject, (2) official grade page exists, (3) exact revised grade/subject PDF retrieved, (4) PDF edition and class verified, (5) topics/outcomes extracted and mapped, and (6) lesson content verified. A subject with an approved listing but no retrievable applicable revised PDF remains an explicit source-availability blocker. Do not fill it from old e-Curriculum content, third-party schemes of work or another grade's PDF.

References checked during this update: NERDC revised curriculum home and its Primary 1–6 links; NERDC's signed 8 September 2025 approved-offerings notice; HeadTeacher.ng's dated 13 August 2026 rollout report (secondary corroboration only); and September 2026 reporting on the three textbook-assessment cycles (secondary corroboration only).


### Search-index discovery update — 2026-11-30 (second pass)

A second targeted search pass was run against the official LMIS host for revised Primary 2, Primary 3, Primary 5 and Primary 6 PDFs, using the official curriculum title and class-specific path prefixes. The search index returned no matching revised Primary documents for those four grades in this pass. This is a **search-discovery negative**, not evidence that the documents do not exist or that the grade landing pages are empty; the previously recorded 403/404 fetch outcomes remain access outcomes only.

The same pass reconfirmed two directly indexed official documents:
- Primary 1 Cultural and Creative Arts, September 2025: https://lmis.nerdcportals.com.ng/pry_1/web/12.pdf
- Primary 4 Basic Digital Literacy, September 2025: https://lmis.nerdcportals.com.ng/pry_4/necurrdc/viewer.html?file=14.pdf

The Primary 4 Basic Digital Literacy search extraction exposes its table of contents and page references: Basics of Computing (digital devices, history, parts, peripherals, input and output devices); Basics Computer Operation (interface customisation, file management, digital content creation); Safety and Protection / Online Safety (safe internet use, phishing, cyberbullying, inclusivity); Basic Computer Programming (programming/game environment, Scratch, block coding, sequence); and Robotics and Artificial Intelligence (robotics, Pictoblox game development, AI). This confirms a usable topic index for that one document, but not the complete learning-outcome text or the rest of Primary 4 subjects.

A revised JSS1 English Studies PDF and JSS1 Social and Citizenship Studies PDF also surfaced in the same index, both dated September 2025. They are recorded as leads for the separate JSS1 audit, not as evidence of Primary coverage. SSS1 Biology and Digital Technologies PDFs dated October 2025 also surfaced and are leads for the senior-secondary audit. Do not treat search-result snippets as binary retrieval, hash verification, or a completed class register.

**Next retrieval requirement:** obtain the original PDF bytes from the official LMIS endpoints (not merely indexed text), calculate SHA-256, extract the complete class/subject/theme/topic/content-detail/outcome tables, and cite page numbers. Continue searching each class and each approved subject separately; do not stop after the first document discovered for a grade.


### First structured grade/subject extraction artifact

The indexed official Primary 4 Basic Digital Literacy table of contents has been transcribed into `docs/curriculum/primary1-6/NERDC_PRIMARY4_BASIC_DIGITAL_LITERACY_TOC.csv`. It contains 23 topic rows with the official subject, theme grouping, topic wording and printed page number. The original PDF binary is now retrieved and SHA-256 verified; learning outcomes remain `NOT_YET_EXTRACTED`, and term allocation remains `NOT_SPECIFIED`. The CSV is an auditable topic inventory, not a completed NERDC subject package or student-delivery authorization. Some table headings are nested (for example, Online Safety appears as a subheading under Safety and Protection); retain the original document's hierarchy when full pages are inspected.


### Full topic/outcome extraction: Primary 4 Christian Religious Studies

The official September 2025 Primary 4 CRS PDF has been opened and its table of contents plus all eleven topic pages inspected. A structured register is committed at `docs/curriculum/primary1-6/NERDC_PRIMARY4_CRS_TOPICS_OUTCOMES.csv`. It records the eleven exact topic labels, printed page numbers, applicable class-level learning outcomes and concise performance-objective summaries. The PDF binary is now retrieved and SHA-256 verified; detailed per-topic objectives remain outstanding.

The eleven topics fall under two themes: “God’s plan for us” (five topics) and “Jesus, the way to the Father” (six topics). The class-level learning outcomes are grouped as printed in the PDF: the first three topics share the relationship-with-God-and-humans outcome; the next two share the revelation/right-and-wrong outcome; the final six share the forgiveness/compassion/love outcome. The CSV preserves this grouping instead of inventing a separate unique outcome for every topic.

The PDF's contents and eleven topic/outcome tables were inspected, and the original PDF binary has now been retrieved and SHA-256 verified. The structured register records the exact topic labels, page numbers, applicable class-level outcomes and concise performance-objective summaries; detailed per-topic objectives and three-term allocation remain pending. School pacing is a separate future task. Source evidence: official PDF https://lmis.nerdcportals.com.ng/pry_4/necurrdc/8.pdf, including its contents and topic/outcome tables on printed pages 1–11.


### Primary 4 Islamic Studies extraction limitation

The official September 2025 Primary 4 Islamic Studies PDF was opened at https://lmis.nerdcportals.com.ng/pry_4/web/9.pdf. The indexed text exposes the cover and introductory material but not the curriculum tables on its eleven content pages; the document's text layer appears unavailable for those pages. A page-image retrieval attempt returned HTTP 404 from the PDF host. Therefore no Islamic Studies topics or learning outcomes have been transcribed into the register, and none have been inferred from CRS or another class. This remains a specific OCR/original-page-retrieval blocker for Primary 4 Islamic Studies.


### Subject-offering denominator artifact

The NERDC-approved subject offerings have been transcribed by class band into `docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SUBJECT_OFFERINGS.csv`. It has 87 rows because it records each pupil-selectable alternative separately: 13 offering rows for each of Primary 1–3 and 16 for each of Primary 4–6. These are not counts of compulsory subjects. The denominator is 9 required subject slots plus one optional Arabic slot in Primary 1–3, and 11 required slots plus optional French and Arabic in Primary 4–6. The two CRS/IS rows represent one mutually exclusive religious-studies slot; the three Nigerian-language choices represent one slot. The user's confirmed choices (Yoruba, Igbo or Hausa; CRS or Islamic Studies by pupil faith) are encoded as choice groups.

The CSV is based on NERDC's signed 8 September 2025 approved-subject notice. It establishes the approved offerings and optional/choice logic, **not** proof that the revised grade-level topic PDF for each class has been published or retrieved. Keep the separate per-grade PDF and topic/outcome verification statuses unchanged.


### Official phased-implementation strategy cross-check

NERDC's official *Revised 9 Year BEC Implementation Strategy* states that the revised curriculum is introduced in phases beginning at Primary 1, Primary 4 and JSS1, then progresses to the next class levels yearly; it explicitly identifies P2–P3 and P5–P6 as subsequent cohorts. Source: https://nerdc.gov.ng/content_manager/Revised%209%20Year%20BEC%20Implementation%20Strategy%203.pdf (page 5).

This confirms why the release register must not simply assume that a September 2025 revised PDF exists for every Primary grade. The owner requirement remains full Primary 1–6 coverage in the first release, but each class must use the latest applicable official edition for its cohort and must be explicit about any grade-level package not yet retrievable. Do not substitute a Primary 1 or Primary 4 PDF into another class. Where a later cohort's revised package is not yet published or cannot be obtained, keep the source/version status visible and continue the grade-specific retrieval work rather than relabelling an earlier cohort's document.


### Cross-level official PDF discovery update — 2026-11-30 (third search pass)

A further targeted search against the official NERDC LMIS host identified additional grade-specific documents. These are recorded as source leads and not as a claim that the full class packages have been retrieved:

| Class | Official document discovered | Edition | Direct official URL | Current verification status |
|---|---|---|---|---|
| Primary 1 | Cultural & Creative Arts | September 2025 | https://lmis.nerdcportals.com.ng/pry_1/necurrdc/12.pdf | 16 TOC topics registered; binary SHA-256 verified against the official PDF fingerprint manifest; detailed performance objectives pending |
| Primary 4 | Basic Digital Literacy | September 2025 | https://lmis.nerdcportals.com.ng/pry_4/necurrdc/14.pdf | 23 TOC topics registered; binary SHA-256 verified; learning outcomes and detailed objectives pending |
| Primary 4 | English Studies | September 2025 | https://lmis.nerdcportals.com.ng/pry_4/necurrdc/1.pdf | 19 TOC topics registered; binary SHA-256 verified; detailed per-topic performance objectives pending |
| Primary 4 | CRS | September 2025 | https://lmis.nerdcportals.com.ng/pry_4/necurrdc/8.pdf | 11 topics and grouped outcomes registered; binary SHA-256 verified; detailed per-topic objectives pending |
| JSS 1 | Social and Citizenship Studies | September 2025 | https://lmis.nerdcportals.com.ng/jss_1/necurrdc/viewer.html?file=10.pdf | Search-indexed full document text; binary/hash not retrieved |
| JSS 2 | Nigerian History | September 2025 | https://lmis.nerdcportals.com.ng/jss_2/necurrdc/viewer.html?file=9.pdf | Search-indexed document text; binary/hash not retrieved |
| SS 1 | English Language | October 2025 | https://lmis.nerdcportals.com.ng/sss_1/necurrdc/viewer.html?file=1.pdf | Search-indexed document text; binary/hash not retrieved |
| SS 1 | Biology | October 2025 | https://lmis.nerdcportals.com.ng/sss_1/necurrdc/viewer.html?file=6.pdf | Search-indexed document text including contents/topics; binary/hash not retrieved |
| SS 1 | Digital Technologies | October 2025 | https://lmis.nerdcportals.com.ng/sss_1/necurrdc/viewer.html?file=4.pdf | Search-indexed document text; binary/hash not retrieved |
| SS 2 | Visual Arts | October 2025 | https://lmis.nerdcportals.com.ng/sss_2/necurrdc/viewer.html?file=24.pdf | Search-indexed document text including contents/topics/outcomes; binary/hash not retrieved |

The SS1 and SS2 URLs use the official senior-secondary LMIS routes; their document covers identify the New Revised Senior Secondary School Curriculum and October 2025 edition. They are useful leads for the separate senior-secondary class/subject inventory, not evidence that all SS1–SS3 subject pathways are covered. In particular, an SS2 Visual Arts document does not establish the student's field-of-study selection or complete SS2/SS3 coverage.

The new JSS1/JSS2 documents likewise do not establish that every required subject PDF for either class has been found. Continue searching by class and exact NERDC-approved subject, then extract all theme/topic/content/outcome tables from each individual document. Search-indexed text is not binary integrity verification; no PDF is marked hash-verified on this basis.

**New immediate leads:** inspect the JSS1 Social and Citizenship Studies, JSS2 Nigerian History, SS1 English Language, SS1 Biology, SS1 Digital Technologies and SS2 Visual Arts documents in full; add their exact topic/outcome rows to the class-specific register only after source-page review. Continue Primary 2, 3, 5 and 6 retrieval separately; this search pass did not establish their complete subject packages.


## Additional verified Primary 4 official document

- **English Studies, Primary 4, September 2025:** https://lmis.nerdcportals.com.ng/pry_4/necurrdc/1.pdf. The official PDF is directly openable and its contents/overview table identifies 19 topics. A structured topic-and-overview register is stored at `docs/curriculum/primary1-6/NERDC_PRIMARY4_ENGLISH_STUDIES_TOC.csv`. The PDF binary was not downloaded into the repository, so SHA-256 remains `NOT_RETRIEVED`; the term-by-term allocation and full per-topic performance-objective extraction remain pending. This is not a full lesson-ready curriculum package.


## Legacy subject-to-NERDC gap matrix

The historical archive baseline contains 11 legacy subject labels, but that does not meet the revised NERDC Primary 1–6 offering. The structured matrix at `docs/curriculum/primary1-6/NERDC_PRIMARY1_6_LEGACY_SUBJECT_GAP_MATRIX.csv` records every required/optional NERDC subject slot and candidate legacy sources. It deliberately marks candidate mappings as requiring content/outcome reconciliation; Nigerian Languages, CRS/Islamic Studies and Nigerian History are missing from the historical baseline, while Basic Digital Literacy, Basic Science and Technology, Social and Citizenship Studies and Pre-vocational Studies require careful content-level mapping. This matrix is not a production import plan and does not declare any class ready.


## Primary 4 Basic Digital Literacy — source-material extraction hold

- Official PDF: https://lmis.nerdcportals.com.ng/pry_4/necurrdc/14.pdf
- Edition: September 2025; original PDF fingerprint is recorded in `docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv` (3,520,514 bytes; SHA-256 `beb64ca447ee992ad20cdbc052536e0201372d38346814543d1d9fd58558f82d`).
- The structured TOC register contains 23 topic rows, with TOC page references 1–8, 10–24.
- The verified PDF extraction pass found printed pages 1–19 and 21–23 containing `Learning Outcome` blocks, but did not find corresponding outcome blocks for TOC pages 20 and 24. The missing pages have not been attached to adjacent topics or filled from another class.
- **Status: mandatory subject and PDF identity verified; topic list registered; full per-topic outcome/content extraction held.** Do not import its 23 topics as fully source-verified or mark Primary 4 Basic Digital Literacy ready until pages 20 and 24 are reconciled against the original PDF.

## Additional verified Primary 1 official document

- **Cultural & Creative Arts, Primary 1, September 2025:** https://lmis.nerdcportals.com.ng/pry_1/necurrdc/12.pdf. The official PDF's overview and contents identify 16 topics across Arts and Crafts, Culture and Tradition, and Performing Arts and Entertainment. A structured register is stored at `docs/curriculum/primary1-6/NERDC_PRIMARY1_CCA_TOC.csv`. Its binary SHA-256 is verified in `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`; full per-topic performance objectives and term allocation remain pending. This is not a complete lesson-ready class package.


## Grade-by-grade NERDC source status

`docs/curriculum/primary1-6/NERDC_PRIMARY1_6_SOURCE_STATUS.csv` mirrors all 87 class/subject-option rows in the official offering denominator and records the exact current source state. At present, four class/subject entries have retrieved topic evidence (Primary 1 CCA; Primary 4 English Studies, Basic Digital Literacy and CRS); the binary SHA-256 values for all four are now verified and recorded. The other 83 grade/subject-option rows remain `SOURCE_NOT_RETRIEVED`. Full per-topic objectives and term allocation remain outstanding even for the four retrieved documents. This is a source-acquisition status register, not a readiness claim.


## Source archive integrity automation

`.github/workflows/primary1-6-source-audit.yml` now includes a read-only integrity job that reconstructs the split Basic 1/3/4 ZIPs and verifies the original SHA-256 plus ZIP integrity for all six Primary archives. A companion job verifies the committed JSS1/JSS2, JSS3 and SS1 source ZIP identities and member counts. These checks establish archive-byte integrity only; they do not approve curriculum content, subject mapping or production import.
