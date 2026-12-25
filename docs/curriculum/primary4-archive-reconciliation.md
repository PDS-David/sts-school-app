# Primary 4 curriculum completion and archive reconciliation

**Class:** Primary 4  
**Original archive:** `BASIC FOUR-20260507T065839Z-3-001.zip`  
**Archive SHA-256:** `69731806a1c59185a4d5f8f408cb87fb0897778265d654676e134615b88d4da5`

## Archive inventory and source identity

- Outer ZIP: 44 entries, including 41 Word documents and 3 nested ZIP archives.
- The 41 outer Word entries contain 7 byte-identical duplicate pairs, leaving 34 distinct outer Word files.
- The nested ZIPs contain 28 further Word entries. Twenty-seven are byte-identical copies of files already present; one is a distinct First-Term Agricultural Science document.
- Recursive total: 69 Word-file entries, 35 distinct document byte streams.
- The 248-row Primary 4 database export covers 28 of the 33 subject-term combinations across the 11 assigned subjects.
- `BASIC FOUR/3rd Term Basic 4/BASIC SCIENCE THIRD TERM PRY 4.docx` is headed **BASIC TECHNOLOGY THIRD TERM PRIMARY 4**. Its content is Basic Technology and is assigned accordingly; it is not treated as Basic Science.

## Five source-missing combinations completed

The supplied archive contains no original source document for these combinations. They now have 38 clearly labelled, newly authored researched lessons. These are not described as recovered or verbatim archive notes.

| Subject and term | Lessons | Curriculum basis |
|---|---:|---|
| Home Economics — First Term | 9 | Lagos State Unified Scheme of Work |
| Home Economics — Second Term | 9 | Lagos State Unified Scheme of Work |
| Basic Science — Third Term | 5 | NERDC Primary 4 Basic Science |
| Basic Technology — First Term | 4 | NERDC curriculum plus approved local term allocation |
| Basic Technology — Second Term | 4 | NERDC curriculum plus approved local term allocation |

The Basic Science Third-Term package now covers all five Primary 4 topic areas absent as distinct records in the supplied export: Safety in Our Environment, Human Body (the mouth), Water, Water Cycle and Measuring Liquids. NERDC does not prescribe term placement; the user has approved this local Third-Term allocation.

NERDC does not prescribe a First/Second-Term allocation for the additional Basic Technology progression. The user has approved the clearly labelled local allocation. It is not represented as an official NERDC term assignment. The original Third-Term Basic Technology source remains preserved.

All 38 lessons have explicit owner approval, pedagogical verification, and assessment-rebuild verification in their provenance. The package tests enforce these gates and verify that each lesson has objectives, explanatory notes, examples, an activity and evaluation prompts.

## Verified source-to-topic mapping update — 25 December 2026

A fresh CI run rechecked the recovered original archive and the exact exported source references. The archive SHA-256 remains `69731806a1c59185a4d5f8f408cb87fb0897778265d654676e134615b88d4da5`.

- **153 of 248** topic source references have exact, fingerprinted archive matches.
- The 153 comprise 11 individually verified mappings plus 142 same-byte alias mappings.
- For each alias mapping, every original archive path is retained. CI confirms the aliases have identical binary SHA-256, identical extracted-text SHA-256, exact term-directory identity, and each contains the complete normalized exported source reference.
- **95 rows remain intentionally unmapped:** 49 have multiple distinct source binaries, 26 have no exact archive text match, and 20 source references are too short for automated matching. None is assigned an arbitrary archive file.
- The 153 mappings establish source provenance only. They do not automatically grant owner release approval. The existing student-delivery approval gate remains in place; short-source flags and unresolved mappings remain withheld. The 33 separately approved archive corrections retain their existing priority and approval checks.
- The 38 researched lessons remain separately approved package content. This change does not insert those lessons into production or alter the 248 existing rows.

Verification run: [Primary 4 source alias verification](https://github.com/PDS-David/sts-school-app/actions/runs/51821593733).

## Owner-authorized student release — 25 December 2026

The owner explicitly authorized release of the 152 content-present original topic records that have exact fingerprinted archive-member provenance. The runtime allowlist is recorded in `sourceManifest.json` as `owner_release_approval.topic_ids`; each of those records is marked `APPROVED_VERIFIED`. Student delivery still requires the exact class, subject, term, order, title, source-reference hash and archive fingerprint to match. This approval does not waive any provenance or identity check.

- **152 topics released**: exact archive match plus content-present source reference.
- **Mathematics, First Term, topic ID 313** remains excluded from the original-source allowlist because it is flagged `SHORT_SOURCE_REVIEW`; its separately approved archive-correction lesson remains deliverable and takes precedence over the short original export.
- **95 unresolved topics remain withheld**: ambiguous, unmatched or too short for automated matching.
- The 16 superseded outline/merged rows remain hidden under the existing suppression rules.
- No production topic rows were imported, updated or deleted; release is a code-controlled student-delivery authorization only.

## Export/source reconciliation

Each exported topic was compared with the canonical Word document selected by subject and term. Normalized token-presence coverage is a triage measure, not a semantic or pedagogical quality score.

- 227 of 248 records have at least 95% token-presence coverage.
- 21 records fall below 95%. Manual inspection found that these records do contain lesson-level source text; the lower token ratio is caused by comparing an individual lesson block with a larger multi-topic document or outline. Two short teaching notes within this group were strengthened by the Roman Numerals and English My Family corrections. The 21 records are not treated as 21 missing topics.

The 21 lower-ratio records are:

| Export IDs | Subject | Manual source disposition |
|---|---|---|
| 262 | Civic Education | Full 571-word topic note is present in the export. |
| 234–237 | Computer Studies | Four lesson blocks contain objectives, teaching content and evaluation; retained as source-backed lessons. |
| 294, 296, 297 | English Language | Reading, grammar, speech-work and composition source content is present; retained. |
| 299 | English Language | Short composition/structure block expanded by the approved archive correction. |
| 444 | Home Economics | Full permanent-stitches lesson note is present; retained. |
| 311 | Mathematics | Original Roman Numerals note was a compact table and objectives; expanded into a complete lesson with symbol values, reading/writing rules, worked examples and evaluation. |
| 319, 320, 322, 323 | Physical & Health Education | Four lesson blocks contain substantive teaching notes and evaluation; retained. |
| 245–247, 249–251 | Social Studies | Six lesson blocks contain substantive content and evaluation; retained. |

The manual review therefore treats this metric as a document-to-topic ratio warning, not evidence that those 21 topic records were absent. The two compact English/Mathematics cases in this group have explicit corrections.

- The source-length audit flagged 45 records: 22 `HIGH_SHORT_SOURCE` and 23 `SHORT_SOURCE_REVIEW`.
- All 45 length-flagged rows now have an explicit disposition: 32 are replaced with expanded lesson notes and 13 are suppressed as superseded outline/merged rows. Three additional superseded rows are also hidden, giving 16 hidden IDs total.
- Length flags are triage indicators, not a lesson-quality verdict. The coverage tests assert that no length-flagged row is left without a correction or an explicit suppression.

## Source parser corrections

### Basic Science — First Term

The canonical source is `1st termBasicscience4.docx`. It begins with a short scheme outline, then detailed lesson notes. The detailed section uses malformed headings such as `WEEK: WEEK 2`. The source resolver now selects the detailed section and normalizes the exact source's malformed week headings so the shared parser can split lesson blocks correctly.

### Cultural & Creative Arts — First Term

The canonical source is `PRY 4 CCA First term E.docx`. It contains a scheme outline followed by detailed lesson notes. The previous exact-source rule kept the outline and truncated the detailed section. The source resolver now retains the detailed lesson section. A regression test confirms that detailed content and later week markers survive while the preceding scheme outline is excluded.

### Home Economics — Third Term

The canonical source is `PRY 4 HOME ECONS RD TERM.docx`. It contains an 11-week outline followed by 10 detailed lesson blocks. The outline-only records are suppressed from student delivery where detailed lessons are present; original rows remain available for staff audit.

## Approved archive-based lesson corrections

The delivery-only correction package now contains **33** newly authored lesson-note replacements mapped to exact existing topic IDs and original exported row identities:

- Basic Science First Term: 11 topics.
- Cultural & Creative Arts First Term: 12 topics.
- Mathematics First Term: 8 topics, including an expanded Roman Numerals lesson.
- English Language: 2 topics.

These replacements are newly authored from the archive topic sequence and source material, not verbatim reproductions. Each correction has owner approval and pedagogical verification. The original topic IDs are preserved; no replacement topic rows are inserted.

The 16 superseded rows remain hidden from students/parents but visible to staff for audit: Basic Science First-Term outline/revision/merged rows, CCA First-Term outline/revision/exam, and Home Economics Third-Term outline-only rows.

## Read-only NERDC student preview

The student NERDC preview now has a fingerprinted Primary 4 static fallback for the three source bundles already committed in the NERDC source register:

- Christian Religious Studies: 11 topics.
- English Studies: 19 topics.
- Mathematics: 22 topics.
- Total: **52 source-backed topics**.

The fallback is served only through the student NERDC preview endpoint in `PREVIEW_ONLY` mode. It exposes topic titles, themes, official pages and learning outcomes, but not raw source tables. It does not activate NERDC as the teaching curriculum, allocate terms, create lessons or assessments, or write student progress. If reviewed P4 packages are later staged, staged subjects take precedence and the static catalogue fills only missing subjects.

## Assessment rebuild behaviour

When a corrected or researched Primary 4 lesson is opened through the learning route:

1. The delivery layer verifies the exact topic identity and approved source fingerprint.
2. Any linked assessment whose stored content fingerprint does not match the approved lesson is closed and tagged as withdrawn.
3. The stale cached lesson summary and assessment link are cleared.
4. The learning route regenerates the lesson summary and a fresh five-question standard assessment from the approved lesson source on the next topic-completion request.
5. Assessment question retrieval, submission and answer review reject stale or withdrawn Primary 4 assessments.

The tests verify the source fingerprint, stale assessment retirement, topic-link clearing, and rejection of an assessment built from old lesson content. The production database is not directly connected in this session, so existing live rows are not bulk-updated here; the deployed learning route performs this rebuild safely when the affected lesson is next accessed. The audited ingestion path also refreshes existing researched-package rows only when their exact subject/term/order/title/package-filename identity matches, closes their stale linked assessments, and clears their cached summaries/assessment links. It never rewrites original archive rows.

## Verification

The Primary 4 CI workflow runs:

- focused Primary 4 tests, including source parser regressions, package approval checks, all 45 source-flag dispositions and assessment retirement;
- the 33-combination coverage audit;
- the backend TypeScript build.

The final run for this completion branch must pass before the changes are merged.

## Safety and provenance

- No production database rows, schema migrations, environment variables or deployment settings are modified by this branch.
- No ingestion with `--yes` is run.
- The original Word archive hash and duplicate inventory are retained above. Exported `source_reference` hashes in `sourceManifest.json` are distinct from the original Word-file hashes.
- The 38 researched lessons and 33 archive corrections are newly authored content with source attribution; they are not represented as copied textbook pages.
