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

The committed audit file `NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json` currently records **7 generated source documents and 118 topic records**:

| Source | Class / subject | Topics |
|---|---|---:|
| P1_CCA | Primary 1 Cultural & Creative Arts | 16 |
| P4_CRS | Primary 4 Christian Religious Studies | 11 |
| JSS1_PHE | JSS1 Physical & Health Education | 18 |
| JSS1_ENGLISH | JSS1 English Studies | 17 |
| JSS1_SOCIAL_CITIZENSHIP | JSS1 Social and Citizenship Studies | 29 |
| JSS2_NIGERIAN_HISTORY | JSS2 Nigerian History | 7 |
| SS1_BIOLOGY | SS1 Biology | 20 |
| **Total** | **7 source documents** | **118** |

The staging importer accepts only the six generated Primary/JSS bundles above (98 topic records). SS1 Biology is retained as source-grounding evidence for the separate SS1 package-delivery path; it is not inserted into the generic topics table by this importer.

## Configured extraction candidates not yet in the committed audit

The builder script also defines additional source candidates, but their JSON bundles are not present in the committed audit and are **not stageable by this importer yet**: JSS1 CRS, JSS2 English Studies, SS1 English Language, SS1 Digital Technologies and SS2 Visual Arts. Their source fingerprints alone do not mean their topic-block extraction is complete.

Primary 4 Basic Digital Literacy remains a mandatory P4 subject, but its 23-topic register is not part of the current generated output. The official PDF's TOC pages 20 and 24 have no matching extracted Learning Outcome page blocks (the PDF page-number inventory jumps from 19 to 21). No page offset or missing outcome has been guessed. It must be resolved before its source material is imported or the P4 subject is marked content-verified.

## Important examples of preserved provenance

- JSS1 Physical & Health Education TOC page 1 is printed as page 2 in the PDF; both references are retained.
- SS1 English page 14 has two topic rows under one shared Learning Outcome. The builder is configured to split that page at the distinct topic headings, retaining shared source-block provenance; the SS1 English bundle is not yet part of the committed audit.
- The JSS2 English PDF has TOC/body-heading differences for the short-play and skit topics. The canonical TOC wording is retained for learners and the detailed-page heading is stored separately when that bundle is generated.

These are source-grounding records for the AI lesson generator, not student-facing lessons or a declaration that any class/subject is ready for release. No package activation or student access is implied.


## Separate JSS1 Mathematics extraction (not a generated/importer bundle)

The September 2025 JSS1 Mathematics source has a separate 24-topic extraction at `docs/curriculum/jss1-jss2-revised/extraction/JSS1_MATHEMATICS_SOURCE_MATERIAL.json`. It preserves the official PDF fingerprint, physical PDF pages, printed-page numbering note, learning outcomes, performance objectives, content/skills, competencies, activities, resources and evaluation guides.

This extraction is deliberately kept outside this directory because it was produced by the JSS1/JSS2 page-table extraction workflow, not by the generated bundle builder described above. It is recorded in `JSS1_JSS2_SUBJECT_REGISTER.csv` as `TOPIC_SOURCE_EXTRACTED`; all three term rows remain blocked because NERDC does not allocate these topics to school terms. It is not part of the seven generated documents or the generic staging-importer allowlist. Topic approval, legacy reconciliation, lesson/assessment review and student-route verification remain outstanding.
