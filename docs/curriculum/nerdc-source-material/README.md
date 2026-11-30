# NERDC topic source material

These JSON bundles are generated from the original September/October 2025 NERDC PDF binaries listed in `../NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`.

Each topic record contains:
- the official class, subject, theme, topic label and printed page reference;
- the registered learning outcome and the outcome printed in the PDF topic block;
- the complete extracted PDF topic block as `source_material`, retaining the official performance objectives, content/knowledge, competencies, learning activities, resources and evaluation guidance where present.

## Mapping safeguards

The builder only creates a bundle when:
1. the downloaded PDF matches the committed byte count and SHA-256;
2. each approved topic is matched to its printed PDF page; each TOC topic is matched to exactly one PDF page by its topic-column heading, with printed page and physical PDF page index recorded; the outcome nearest each topic heading is retained; multiple topics on one page are split at distinct topic headings; pages not represented in the TOC are preserved separately and never attached by guesswork;
3. every topic title or documented detailed-page heading is present in its corresponding page block; an ambiguous alignment fails closed.

It fails closed when a topic heading matches zero or multiple PDF pages, when a required page has no Learning Outcome block, or when multiple topics share a page without distinct headings. It does not guess term allocation, generate lesson text, modify canonical curriculum rows or write to the production database.

## Current generated coverage

The current extraction batch targets thirteen fingerprinted source documents and 256 topic-level records. Exact mapped and unassigned PDF-block counts are recorded in the generated audit JSON:
- Primary 1 Cultural & Creative Arts — 16
- Primary 4 CRS — 11
- JSS1 Physical & Health Education — 18
- JSS1 CRS — 16
- JSS1 English Studies — 17
- JSS1 Social and Citizenship Studies — 29
- JSS2 Nigerian History — 7
- SS1 Biology — 20
- JSS2 English Studies — 20
- SS1 English Language — 40
- SS1 Digital Technologies — 17
- SS2 Visual Arts — 22

Printed PDF page numbers are stored separately from TOC page references. For example, JSS1 Physical & Health Education topic page 1 in the TOC is printed as page 2 in the PDF; the importer preserves both references.

The SS1 English page 14 contains two topic rows under one shared Learning Outcome; the importer splits the page into separate per-topic source extracts while retaining the shared source-block provenance.

The JSS2 English PDF has two TOC/body-heading differences: page 18 is registered as “Reading and Appreciation of short plays” while the body heading reads “Reading and Appreciating class-appropriate plays”; page 19 is registered as “Creating good skits” while the body heading reads “Skit-making”. The canonical TOC wording is retained for learners, and the detailed-page heading is preserved separately in each source bundle.

Primary 4 Basic Digital Literacy remains a separately recorded mandatory Primary 4 subject, but its 23-topic register is not yet in this extraction batch: the official PDF's TOC pages 20 and 24 have no matching extracted `Learning Outcome` page blocks (the PDF page-number inventory jumps from 19 to 21). No page offset or missing outcome has been guessed. It must be resolved before its source material is imported or the Primary 4 subject is marked content-verified.

Other official PDFs remain outside this extraction batch until their topic registers, learning outcomes and page mappings have been independently verified.

These are source-grounding records for the existing AI lesson generator, not student-facing lessons or a declaration that a subject is ready for release.
