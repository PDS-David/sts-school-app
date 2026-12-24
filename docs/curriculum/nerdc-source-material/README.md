# NERDC topic source material

These JSON bundles are generated from source PDFs and page-preserving text extracts. Official portal PDFs are listed in `../NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`; the owner-uploaded Primary 2 CCA and Social and Citizenship Studies PDFs are explicitly identified by filename, byte count and SHA-256 in their TOC registers and source JSONs.

Each topic record contains the official class, subject, theme, topic label, TOC page, PDF printed page and physical PDF page index; registered and PDF learning outcomes; and the extracted PDF topic block as `source_material`, retaining official performance objectives, content/knowledge, competencies, learning activities, resources and evaluation guidance where present.

## Mapping safeguards

The builder only creates a bundle when:
1. the source PDF matches the committed byte count and SHA-256; official portal downloads are re-fingerprinted in CI, while the two owner-uploaded Primary 2 PDFs retain their explicit owner-upload provenance and independently checked fingerprints;
2. each TOC topic matches exactly one PDF page by its topic-column heading;
3. shared pages are split only at distinct topic headings; and
4. every required learning-outcome block and topic heading is present; adjacent continuation blocks are attached only when the page is physically adjacent, repeats the preceding topic's learning outcome, has no new TOC topic heading, and follows a page mapped to exactly one topic.

Ambiguous or missing mappings fail closed. A continuation block is never treated as a new topic or silently discarded: the exact adjacent-page/same-outcome/no-new-heading rule must be satisfied, otherwise the block remains separately recorded and the audit fails. The builder does not guess term allocation, generate lesson text, modify canonical curriculum rows or write to the production database.

## Current committed extraction

The committed audit file `NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json` records **14 source documents with recorded binary fingerprints and 273 TOC topics**. All 273 topics have exact topic-heading mappings and substantive source material; all **293 extracted learning-outcome blocks are mapped**, with **zero unresolved topics and zero unmapped blocks**.

| Source | Class / subject | Topics |
|---|---|---:|
| P1_CCA | Primary 1 Cultural & Creative Arts | 16 |
| P2_CCA | Primary 2 Cultural & Creative Arts (CCA) | 18 |
| P2_SOCIAL_CITIZENSHIP | Primary 2 Social and Citizenship Studies | 22 |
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
| **Total** | **14 source documents** | **273** |

The aggregate source-block accounting is **293 extracted blocks = 293 mapped blocks + 0 unmapped blocks**. The 19 previously unmapped continuation blocks across JSS1 CRS, SS1 Digital Technologies and SS2 Visual Arts, plus two Primary 2 Social and Citizenship continuation blocks, are now attached to their preceding topics only where the same learning outcome and page structure prove continuity.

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

These 23 bundles are additional to the generated-audit documents listed above; that audit now includes P1_CCA, P2_CCA, P2_SOCIAL_CITIZENSHIP and P4_CRS. The generated audit records 14 source documents and 273 TOC topics. Together, the repository contains **37 Primary/JSS/SS source JSON documents** across the two extraction workflows, including **27 Primary source bundles covering 395 topics**. The generated audit JSON remains a report of the builder's own output and has deliberately not been falsified or expanded to include files it did not generate.

**Delivery boundary:** these 328 topic/source blocks are not learner-ready lesson packages, independently quality-assured assessment packages, owner-approved package snapshots, or student-delivery authorization. They improve source/topic coverage evidence for Primary 1, Primary 2 and Primary 4 only. They do not make those classes complete and do not change any production record or student-access setting.

## Topic and continuation mapping closure

The 19 previously unmatched blocks in JSS1 CRS, SS1 Digital Technologies and SS2 Visual Arts were checked against their preceding topic pages. Each is physically adjacent, repeats the same learning outcome, and contains no new TOC topic heading. Two equivalent continuation pages in Primary 2 Social and Citizenship Studies were verified the same way. No topic title was invented or deduplicated.

| Source | Continuation printed pages | Preceding topic printed pages | Blocks attached |
|---|---|---|---:|
| JSS1_CRS | 11 | 10 | 1 |
| SS1_DIGITAL_TECHNOLOGIES | 4, 6, 9, 13, 17, 21 | 3, 5, 8, 12, 16, 20 | 6 |
| SS2_VISUAL_ARTS | 4, 6, 8, 10, 16, 18, 25, 27, 29, 31, 33, 35 | 3, 5, 7, 9, 15, 17, 24, 26, 28, 30, 32, 34 | 12 |
| P2_SOCIAL_CITIZENSHIP | 12, 14 | 11, 13 | 2 |
| **Total** | **21 continuation pages** | — | **21** |

### Six-topic closure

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

The CI source audit verifies the committed source fingerprints, extracted topic mappings, source-page projections and source-archive checks. The optional fresh-download job reports each official NERDC PDF as either freshly fingerprint-verified or `NETWORK_UNAVAILABLE`; a network-unavailable result is not counted as a fresh fingerprint, but it does not invalidate the committed fingerprint record. Real HTTP errors, non-PDF responses, byte-size changes and SHA-256 mismatches remain hard failures. The two Primary 2 owner-uploaded PDFs are separately identified by their original Library filenames, byte counts and SHA-256 values; they are not misrepresented as official portal URLs.

The repository checks verify source identity and content projection. They do not, by themselves, prove a live authenticated student session or a production database activation.

## Important examples of preserved provenance

- JSS1 Physical & Health Education TOC page 1 is printed as page 2 in the PDF; both references are retained.
- SS1 English page 14 has two topic rows under one shared Learning Outcome. The builder splits that page at the distinct topic headings, retaining shared source-block provenance; the SS1 English bundle is committed.
- The JSS2 English PDF has TOC/body-heading differences for the short-play and skit topics. The canonical TOC wording is retained for learners and the detailed-page heading is stored separately.

JSS1 CRS, PHE and Social/Citizenship lesson assets are retained for owner review, but the source packages are not student-visible. Whole-package activation is blocked for all three until an exact owner approval covers the complete source package version and every topic; the single approved CRS “Call to Repentance” lesson does not authorize activation of the full CRS source bundle. The SS1 English idioms and noun-phrase lessons retain their existing owner approvals; the mood/tone/purpose supplement remains `PENDING` with no approval reference and is withheld from authenticated student delivery. No database staging, activation, production write or deployment has been performed. No school term is inferred from the NERDC sources.


## Separate JSS1 Mathematics extraction (not a generated/importer bundle)

The September 2025 JSS1 Mathematics source has a separate 24-topic extraction at `docs/curriculum/jss1-jss2-revised/extraction/JSS1_MATHEMATICS_SOURCE_MATERIAL.json`. It preserves the official PDF fingerprint, physical PDF pages, printed-page numbering note, learning outcomes, performance objectives, content/skills, competencies, activities, resources and evaluation guides.

This extraction is deliberately kept outside this directory because it was produced by the JSS1/JSS2 page-table extraction workflow, not by the generated bundle builder described above. It is recorded in `JSS1_JSS2_SUBJECT_REGISTER.csv` as `TOPIC_SOURCE_EXTRACTED`; all three term rows remain blocked because NERDC does not allocate these topics to school terms. It is not part of the 12 generated source documents or the generic staging-importer allowlist. Topic approval, legacy reconciliation, lesson/assessment review and student-route verification remain outstanding.
