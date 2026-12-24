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

## Additional committed Primary source JSON outside the generated audit

A fresh read-only inventory of the current repository tree found **23 additional Primary source JSON bundles** that are already committed but are not included in the seven-document generated audit above. These bundles must not be described as missing or as unextracted merely because they were produced by the separate owner-upload extraction workflow rather than by `build-nerdc-topic-source-material.mjs`.

| Class | Source bundle | Topics |
|---|---|---:|
| Primary 1 | P1_ARABIC | 5 |
| Primary 1 | P1_BASIC_SCIENCE | 11 |
| Primary 1 | P1_CRS | 11 |
| Primary 1 | P1_ENGLISH | 24 |
| Primary 1 | P1_HAUSA | 23 |
| Primary 1 | P1_IGBO | 14 |
| Primary 1 | P1_ISLAMIC_STUDIES | 6 |
| Primary 1 | P1_MATHEMATICS | 19 |
| Primary 1 | P1_NIGERIAN_HISTORY | 6 |
| Primary 1 | P1_PHYSICAL_HEALTH_EDUCATION | 9 |
| Primary 1 | P1_SOCIAL_CITIZENSHIP_STUDIES | 17 |
| Primary 1 | P1_YORUBA | 17 |
| **Primary 1 subtotal** | **12 bundles** | **162** |
| Primary 2 | P2_BASIC_SCIENCE | 12 |
| Primary 2 | P2_CRS | 18 |
| Primary 2 | P2_ENGLISH | 16 |
| Primary 2 | P2_HAUSA | 20 |
| Primary 2 | P2_ISLAMIC_STUDIES | 7 |
| Primary 2 | P2_MATHEMATICS | 15 |
| Primary 2 | P2_NIGERIAN_HISTORY | 6 |
| Primary 2 | P2_PHE | 13 |
| Primary 2 | P2_YORUBA | 18 |
| **Primary 2 subtotal** | **9 bundles** | **125** |
| Primary 4 | P4_ENGLISH | 19 |
| Primary 4 | P4_MATHEMATICS | 22 |
| **Primary 4 subtotal** | **2 bundles** | **41** |
| **Total additional** | **23 bundles** | **328** |

The inventory was checked directly against each JSON file on `master`. All 328 topic records have a non-empty extracted `source_material` field and a populated PDF/registered learning-outcome field. The bundles retain September 2025 edition metadata and a source-binary SHA-256. Most record an owner-upload date rather than an original NERDC portal document number/URL; that locator limitation is retained and is not silently converted into a public URL or a claim of independent binary re-hashing.

These 23 bundles are additional to the generated-audit documents listed above; that audit already includes P1_CCA and P4_CRS. On this branch, `NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json` records 12 generated source documents and 233 TOC topics. Thus the repository contains 30 Primary/JSS/SS1 source JSON documents across the two extraction workflows. The generated audit JSON remains a report of the builder's own output and has deliberately not been falsified or expanded to include files it did not generate.

**Delivery boundary:** these 328 topic/source blocks are not learner-ready lesson packages, independently quality-assured assessment packages, owner-approved package snapshots, or student-delivery authorization. They improve source/topic coverage evidence for Primary 1, Primary 2 and Primary 4 only. They do not make those classes complete and do not change any production record or student-access setting.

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

The generic NERDC importer is read-only by default. `--apply` stages verified source bundles, but staging alone does not make topics visible to students. Whole-package activation is deliberately disabled until an exact owner-approved release record covers the complete source package version and every topic in it.

At this checkpoint, **no complete JSS1 source bundle has package-level owner approval**:

- JSS1 CRS contains 16 source topics. The owner-approved “Call to Repentance” lesson is an exact single-lesson decision; it does not approve the full CRS source bundle.
- JSS1 Physical & Health Education contains 18 source topics and has no complete package approval.
- JSS1 Social and Citizenship Studies contains 29 source topics and has no complete package approval.

Accordingly, `--activate-package` rejects all three JSS1 source IDs. The guard is enforced both by argument parsing and inside the activation function, so direct function calls cannot bypass it. No database staging, activation or deployment is authorized by this documentation. A source bundle can be reviewed and staged in a controlled environment, but it remains unavailable to students until the owner approves the exact complete package version.

The SS1 English mood/tone/purpose supplement is implemented in the source package but its `content_approval` remains `PENDING` with no owner approval reference. The authenticated SS1 student-delivery adapter withholds it. The 152 separately approved English lessons remain available under their existing approvals. The NERDC source does not allocate a school term; the supplement's legacy first-term grouping remains provisional and is not a substitute for an owner term decision.

Existing approved lesson content is preserved. No external subject-lead approval gate is introduced; the school owner is the content reviewer.

## Verification status

The CI source audit verifies the committed source fingerprints, extracted topic mappings, source-page projections and source-archive checks. The optional fresh-download job reports each official NERDC PDF as either freshly fingerprint-verified or `NETWORK_UNAVAILABLE`; it does not count HTTP 000 as a fingerprint pass. The latest refresh attempt received HTTP 000 from all 14 official URLs after retry, so fresh remote re-verification remains unconfirmed. This is distinct from the passing committed source/archive integrity checks. Real HTTP errors, non-PDF responses, byte-size changes and SHA-256 mismatches remain hard failures.

The repository checks verify source identity and content projection. They do not, by themselves, prove a live authenticated student session or a production database activation.

## Important examples of preserved provenance

- JSS1 Physical & Health Education TOC page 1 is printed as page 2 in the PDF; both references are retained.
- SS1 English page 14 has two topic rows under one shared Learning Outcome. The builder splits that page at the distinct topic headings, retaining shared source-block provenance; the SS1 English bundle is committed.
- The JSS2 English PDF has TOC/body-heading differences for the short-play and skit topics. The canonical TOC wording is retained for learners and the detailed-page heading is stored separately.

JSS1 CRS, PHE and Social/Citizenship lesson assets are retained for owner review, but the source packages are not student-visible. Whole-package activation is blocked for all three until an exact owner approval covers the complete source package version and every topic; the single approved CRS “Call to Repentance” lesson does not authorize activation of the full CRS source bundle. The SS1 English idioms and noun-phrase lessons retain their existing owner approvals; the mood/tone/purpose supplement remains `PENDING` with no approval reference and is withheld from authenticated student delivery. No database staging, activation, production write or deployment has been performed. No school term is inferred from the NERDC sources.


## Separate JSS1 Mathematics extraction (not a generated/importer bundle)

The September 2025 JSS1 Mathematics source has a separate 24-topic extraction at `docs/curriculum/jss1-jss2-revised/extraction/JSS1_MATHEMATICS_SOURCE_MATERIAL.json`. It preserves the official PDF fingerprint, physical PDF pages, printed-page numbering note, learning outcomes, performance objectives, content/skills, competencies, activities, resources and evaluation guides.

This extraction is deliberately kept outside this directory because it was produced by the JSS1/JSS2 page-table extraction workflow, not by the generated bundle builder described above. It is recorded in `JSS1_JSS2_SUBJECT_REGISTER.csv` as `TOPIC_SOURCE_EXTRACTED`; all three term rows remain blocked because NERDC does not allocate these topics to school terms. It is not part of the 12 generated source documents or the generic staging-importer allowlist. Topic approval, legacy reconciliation, lesson/assessment review and student-route verification remain outstanding.
