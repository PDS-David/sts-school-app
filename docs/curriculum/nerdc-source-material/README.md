# NERDC topic source material

These JSON bundles are generated from the original September/October 2025 NERDC PDF binaries listed in `../NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`.

Each topic record contains:
- the official class, subject, theme, topic label and printed page reference;
- the registered learning outcome and the outcome printed in the PDF topic block;
- the complete extracted PDF topic block as `source_material`, retaining the official performance objectives, content/knowledge, competencies, learning activities, resources and evaluation guidance where present.

## Mapping safeguards

The builder only creates a bundle when:
1. the downloaded PDF matches the committed byte count and SHA-256;
2. each approved topic is matched to its printed PDF page; all `Learning Outcome` blocks on that page are retained, including multiple blocks for one topic; the number of unique registered pages must exist in the PDF; multiple topics on one page are split only by an explicit reviewed rule; unmatched blocks are preserved separately and never attached by guesswork;
3. every topic title or documented detailed-page heading is present in its corresponding page block; an ambiguous alignment fails closed.

It fails closed when the topic register cannot be mapped to one unique contiguous run of source blocks. It does not guess term allocation, generate lesson text, modify canonical curriculum rows or write to the production database.

## Current generated coverage

The first extraction batch targets eleven source documents and 217 topic-level source records from 222 extracted Learning Outcome blocks:
- Primary 1 Cultural & Creative Arts — 16
- Primary 4 CRS — 11
- JSS1 Physical & Health Education — 18
- JSS1 English Studies — 17
- JSS1 Social and Citizenship Studies — 29
- JSS2 Nigerian History — 7
- SS1 Biology — 20
- JSS2 English Studies — 20
- SS1 English Language — 40
- SS1 Digital Technologies — 17
- SS2 Visual Arts — 22

The SS1 English page 14 contains two topic rows under one shared Learning Outcome; the importer splits the page into separate per-topic source extracts while retaining the shared source-block provenance.\n\nThe JSS2 English PDF has two TOC/body-heading differences: page 18 is registered as “Reading and Appreciation of short plays” while the body heading reads “Reading and Appreciating class-appropriate plays”; page 19 is registered as “Creating good skits” while the body heading reads “Skit-making”. The canonical TOC wording is retained for learners, and the detailed-page heading is preserved separately in each source bundle.

Other verified PDFs are intentionally not forced into a one-block-per-topic mapping where their extracted page structure and topic-register counts differ. Those require a page-level mapping audit before source material is attached to topics.

These are source-grounding records for the existing AI lesson generator, not student-facing lessons or a declaration that a subject is ready for release.
