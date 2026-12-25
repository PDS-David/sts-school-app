# JSS1 NERDC reference preview — MVP

**Scope:** A read-only student-facing reference catalogue for the September 2025 revised NERDC JSS1 curriculum. This does not activate the revised curriculum, allocate school terms, import legacy topics, or create student lessons/assessments/progress.

## Available preview catalogues

The current release includes five fingerprinted topic catalogues with 104 source topics:

| Subject | Topics | Source ID |
|---|---:|---|
| English Studies | 17 | JSS1_ENGLISH |
| Mathematics | 24 | JSS1_MATHEMATICS |
| Physical & Health Education | 18 | JSS1_PHE |
| CRS | 16 | JSS1_CRS |
| Social and Citizenship Studies | 29 | JSS1_SOCIAL_CITIZENSHIP |
| **Total** | **104** | |

Each topic retains its source title, theme, official page, learning outcome and source-package fingerprint. Raw source tables and full source material are not returned by the preview endpoint.

The catalogue is intentionally limited to these five extracted source bundles. Other JSS1 subject PDFs identified in the 22-document source intake are not shown as topics until their topic/outcome extraction is completed and validated.

## Student access behaviour

- Students with class `JSS1` can open the separate NERDC reference preview.
- The endpoint returns `PREVIEW_ONLY`; it is not an active lesson or assessment feed.
- No term/week assignment is inferred; the NERDC source does not provide the school's term timetable.
- Previewing does not write topic completion, scores, achievements or learning progress.
- Existing staged database packages remain preferred. The static bundles fill the preview when no matching staged package exists and supplement subjects missing from partial staging.
- The active curriculum and legacy learning routes are unchanged.

## Separate legacy archive status

The owner-supplied JSS1 legacy archive has a reproducible 369-row importer dry-run, but the archive has unresolved content/provenance decisions and no production import has been authorized or performed. The production database currently has no JSS1 legacy topic rows. The 369-row dry-run is not represented as an active student curriculum.

The legacy intake report records:
- 268 clean planned rows;
- 69 rows requiring substantive review;
- 32 title-cleanup rows;
- 9 Music rows pending unsupported RTF/provenance review;
- 26 scheme/exclusion rows and 3 parser artifacts outside the import plan.

The open decisions include scheme rows leaking into English/Yoruba/Agricultural Science/CCA, subject misclassification, absent term files, Business Studies and Basic Technology source exclusions, and Music provenance. Do not import until these decisions are reconciled. Do not fill gaps with the NERDC preview topics.

## Safety boundary

No database write, package staging, package activation, term allocation, legacy import, production deployment or curriculum switch is part of this preview-only implementation.
