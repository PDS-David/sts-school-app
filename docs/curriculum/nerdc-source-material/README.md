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

The generic NERDC importer remains read-only by default. The explicit JSS1 activation path is now implemented for the three requested subjects only:

- JSS1 CRS (canonical app subject: `CRS/IRS`)
- JSS1 Physical & Health Education
- JSS1 Social and Citizenship Studies

The activation command reads and verifies only those three source bundles, stages them, creates source-linked NERDC topic rows, links each staged topic to its canonical topic row, and marks only those three packages `ACTIVE`. It does not update or delete legacy topic rows. Once a package is active, the student subject/topic queries use its NERDC topics instead of legacy topic rows for that class and subject. Activation is serialized by a transaction-scoped class/subject lock and refuses to replace a different active package.

NERDC does not allocate these JSS1 topics to school terms. The activation path deliberately stores `term_id=NULL` and `term_label=NULL`; it does not invent a term. When term-PIN enforcement is enabled, a term-unassigned topic requires the student to have redeemed the PIN for the school's currently selected term; topics with an explicit term still require that matching PIN. Topic order follows the verified NERDC source order. The sequence gate continues to require passing the preceding topic when that policy is enabled.

Run from the repository root after the migrations have been applied and the database connection points to the intended STS environment:

```bash
cd backend
CONFIRM_NERDC_SOURCE_IMPORT=I_HAVE_REVIEWED_THE_DRY_RUN npm run db:nerdc-source-material -- --apply --activate-package JSS1_CRS,JSS1_PHE,JSS1_SOCIAL_CITIZENSHIP
```

The environment confirmation is an execution safeguard for any database write, not a curriculum-content approval gate. The importer remains read-only unless `--apply` is supplied.

The command stages only the three requested JSS1 bundles when activation IDs are supplied; it does not stage the other 27 accepted bundles. The generic importer does not activate SS1 English. SS1 English remains on its separate SS1 subject-package delivery path, where the mood/tone/purpose supplement is included and authenticated student-delivery tests cover it. Its first-term package grouping is explicitly provisional because the NERDC source does not specify a term.

The JSS1 CRS authored lesson supplement is included as a targeted teacher/student resource with four objectives, Bible-account coverage, activities and a 20-mark assessment. The generic active topic route uses the official source reference to generate the learner's topic lesson and assessment. The PHE and Social and Citizenship Studies topic resources already exist in their student-package folders and are covered by content-presence tests.

## Verification status

The official PDF fingerprint job completed successfully in GitHub Actions for this source-audit run. The four JSS1 source PDFs and the SS1 English PDF matched their committed byte lengths and SHA-256 fingerprints. The source audit generated and committed the bundles; the exact six-topic test asserts the official page, printed page, physical PDF page, source block and substantive Learning Outcome content.

The repository checks verify source identity and content projection. They do not, by themselves, prove a live authenticated student session or a production database activation.

## Important examples of preserved provenance

- JSS1 Physical & Health Education TOC page 1 is printed as page 2 in the PDF; both references are retained.
- SS1 English page 14 has two topic rows under one shared Learning Outcome. The builder splits that page at the distinct topic headings, retaining shared source-block provenance; the SS1 English bundle is committed.
- The JSS2 English PDF has TOC/body-heading differences for the short-play and skit topics. The canonical TOC wording is retained for learners and the detailed-page heading is stored separately.

The JSS1 CRS, PHE and Social/Citizenship lessons are present in the student-package folders. The SS1 English idioms, noun-phrase and mood/tone/purpose supplements are included in the implemented English package and its student-delivery adapter. The targeted JSS1 activation command is implemented, but the staging/production database write and live authenticated student session have not yet been executed. No school term is inferred for the JSS1 packages.


## Separate JSS1 Mathematics extraction (not a generated/importer bundle)

The September 2025 JSS1 Mathematics source has a separate 24-topic extraction at `docs/curriculum/jss1-jss2-revised/extraction/JSS1_MATHEMATICS_SOURCE_MATERIAL.json`. It preserves the official PDF fingerprint, physical PDF pages, printed-page numbering note, learning outcomes, performance objectives, content/skills, competencies, activities, resources and evaluation guides.

This extraction is deliberately kept outside this directory because it was produced by the JSS1/JSS2 page-table extraction workflow, not by the generated bundle builder described above. It is recorded in `JSS1_JSS2_SUBJECT_REGISTER.csv` as `TOPIC_SOURCE_EXTRACTED`; all three term rows remain blocked because NERDC does not allocate these topics to school terms. It is not part of the seven generated documents or the generic staging-importer allowlist. Topic approval, legacy reconciliation, lesson/assessment review and student-route verification remain outstanding.
