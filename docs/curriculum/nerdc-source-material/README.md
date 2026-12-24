# NERDC topic source material

These JSON bundles are generated from original September/October 2025 NERDC PDF binaries listed in `../NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`.

Each topic record contains the official class, subject, theme, topic label, TOC page, PDF printed page and physical PDF page index; registered and PDF learning outcomes; and the extracted PDF topic block as `source_material`, retaining official performance objectives, content/knowledge, competencies, learning activities, resources and evaluation guidance where present.

## Mapping safeguards

The builder only creates a bundle when:
1. the downloaded PDF matches the committed byte count and SHA-256;
2. each TOC topic matches exactly one PDF page by its topic-column heading;
3. shared pages are split only at distinct topic headings; and
4. every required learning-outcome block and topic heading is present.

Ambiguous or missing mappings fail closed. Unmatched PDF blocks are preserved separately and are never attached to topics by guesswork. The builder does not guess term allocation, generate lesson text, modify canonical curriculum rows or write to the production database.

## Current committed extraction

The committed audit file `NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json` records **12 fingerprint-pinned source documents and 233 TOC topics**. All 233 topics now have exact topic-heading mappings and substantive source material; **zero topics remain unresolved**.

| Source | Class / subject | Topics |
|---|---|---:|
| P1_CCA | Primary 1 Cultural & Creative Arts | 16 |
| P4_CRS | Primary 4 Christian Religious Studies | 11 |
| JSS1_PHE | JSS1 Physical & Health Education | 18 |
| JSS1_CRS | JSS1 Christian Religious Studies | 16 |
| JSS1_ENGLISH | JSS1 English Studies | 17 |
| JSS1_SOCIAL_CITIZENSHIP | JSS1 Social and Citizenship Studies | 29 |
| JSS2_NIGERIAN_HISTORY | JSS2 Nigerian History | 7 |
| SS1_BIOLOGY | SS1 Biology | 20 |
| JSS2_ENGLISH | JSS2 English Studies | 20 |
| SS1_ENGLISH | SS1 English Language | 40 |
| SS1_DIGITAL_TECHNOLOGIES | SS1 Digital Technologies | 17 |
| SS2_VISUAL_ARTS | SS2 Visual Arts | 22 |
| **Total** | **12 source documents** | **233** |

The aggregate source-block accounting is **251 extracted blocks = 232 mapped blocks + 19 preserved unmapped blocks**. The 19 unmatched blocks remain available for later reconciliation; they have not been assigned to topics by guesswork.

## Six-topic closure

The six previously unresolved topics are now mapped to their original extracted blocks:

| Class / subject | Official topic page | PDF printed page | Physical PDF page index | Source block |
|---|---:|---:|---:|---:|
| JSS1 CRS — Call to Repentance | 13 | 14 | 26 | 14 |
| JSS1 PHE — Disaster and risk management | 17 | 18 | 30 | 17 |
| JSS1 Social and Citizenship Studies — Common Crimes and Insecurity | 4 | 4 | 18 | 4 |
| SS1 English — Idiomatic Expressions | 22 | 21 | 35 | 21 |
| SS1 English — Noun Phrase | 28 | 27 | 41 | 27 |
| SS1 English — Comprehension: writer’s mood, tone and purpose | 29 | 28 | 42 | 28 |

The detailed SS1 English PDF heading for the TOC topic **Noun Phrase** is printed as **“Nouns Phrase”**; the TOC title remains canonical while the detailed heading is retained in `source_heading`. The source-block extractor also handles the wrapped first-column headings and the objective-column text spill without relaxing page uniqueness.

The staging importer now includes JSS1 CRS alongside the existing Primary/JSS source bundles. SS1 English remains on its separate SS1 subject-package delivery path and is not inserted through the generic JSS importer.

## Staging and student visibility

The generic NERDC importer remains **staging-only**. It writes to `nerdc_curriculum_packages` and `nerdc_curriculum_topics`; staged packages are not student-visible and do not overwrite legacy topic rows. Package activation remains a separate operation because the NERDC PDFs do not allocate these topics to school terms. No term has been inferred for the JSS1 topics.

The SS1 English mood/tone/purpose supplement is included in the existing SS1 English package and the authenticated SS1 lesson-delivery tests. Its current first-term grouping is explicitly marked provisional because the NERDC source does not specify a term. The JSS1 CRS lesson supplement is authored and validated as a targeted lesson file; generic student-route activation still needs the staged package workflow and an authenticated JSS1 journey check.

## Current verification limitation

The latest GitHub Actions fingerprint job could not re-download the official NERDC PDFs because the source host timed out (HTTP 000). The source bundles retain the previously recorded SHA-256 values and exact block/page provenance, and the repository-side heading/content checks pass. A fresh network fingerprint run is still required before describing the PDFs as re-downloaded and reverified in this run.

## Important examples of preserved provenance

- JSS1 Physical & Health Education TOC page 1 is printed as page 2 in the PDF; both references are retained.
- SS1 English page 14 has two topic rows under one shared Learning Outcome. The builder is configured to split that page at the distinct topic headings, retaining shared source-block provenance; the SS1 English bundle is not yet part of the committed audit.
- The JSS2 English PDF has TOC/body-heading differences for the short-play and skit topics. The canonical TOC wording is retained for learners and the detailed-page heading is stored separately when that bundle is generated.

These are source-grounding records for the AI lesson generator, not student-facing lessons or a declaration that any class/subject is ready for release. No package activation or student access is implied.


## Separate JSS1 Mathematics extraction (not a generated/importer bundle)

The September 2025 JSS1 Mathematics source has a separate 24-topic extraction at `docs/curriculum/jss1-jss2-revised/extraction/JSS1_MATHEMATICS_SOURCE_MATERIAL.json`. It preserves the official PDF fingerprint, physical PDF pages, printed-page numbering note, learning outcomes, performance objectives, content/skills, competencies, activities, resources and evaluation guides.

This extraction is deliberately kept outside this directory because it was produced by the JSS1/JSS2 page-table extraction workflow, not by the generated bundle builder described above. It is recorded in `JSS1_JSS2_SUBJECT_REGISTER.csv` as `TOPIC_SOURCE_EXTRACTED`; all three term rows remain blocked because NERDC does not allocate these topics to school terms. It is not part of the seven generated documents or the generic staging-importer allowlist. Topic approval, legacy reconciliation, lesson/assessment review and student-route verification remain outstanding.
