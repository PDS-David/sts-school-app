# JSS 3 validation report

Branch `curriculum/import-jss3-20261130-q7m2` — import-preparation contribution only. No database was contacted and no importer code, migration or existing curriculum record was changed.

## 1. Class and archive identification (automatic)
- Class: **JSS 3** only. Three archives (`JSS3 1ST TERM`, `JSS3 2ND TERM`, `JSS3 3RD TERM`; 14 + 14 + 11 = 39 files) plus one standalone RTF.
- Formats: 35 DOCX, 3 DOC, 1 RTF (inside the 1ST TERM archive) and a byte-identical standalone copy of that RTF. No XLS/XLSX/CSV/PDF/TXT present. No file was unreadable. Per-file results: `source_reconciliation.csv`.
- Tools: the repository's own importer in **dry-run mode** (`cd backend && node --import tsx src/db/ingestTopics.ts --root <root> --school-code secondary`, no `--yes`, no database), `pandoc`/LibreOffice for an independent text pass, LibreOffice for the RTF scratch conversion.
- JSS 3 normal instruction + examination preparation applies (SS 3-only rule not relevant).

## 2. Counts (importer-parsed rows = import-ready rows)
| Subject | 1st Term | 2nd Term | Total | of which from 3rd-Term sources | Instructional | Revision | Examination |
|---|---:|---:|---:|---:|---:|---:|---:|
| Agricultural Science | 10 | 8 | 18 | 3 | 17 | 1 | 0 |
| Basic Science | 11 | 12 | 23 | 5 | 23 | 0 | 0 |
| Basic Technology | 10 | 15 | 25 | 5 | 22 | 2 | 1 |
| Business Studies | 6 | 9 | 15 | 5 | 15 | 0 | 0 |
| Civic Education | 8 | 10 | 18 | 0 | 16 | 2 | 0 |
| Cultural & Creative Arts | 12 | 13 | 25 | 5 | 24 | 1 | 0 |
| English Language | 24 | 31 | 55 | 7 | 53 | 1 | 1 |
| French | 9 | 8 | 17 | 0 | 16 | 1 | 0 |
| Home Economics | 9 | 10 | 19 | 5 | 19 | 0 | 0 |
| Mathematics | 10 | 9 | 19 | 0 | 16 | 1 | 2 |
| Music | 3 | 11 | 14 | 5 | 13 | 1 | 0 |
| Physical & Health Education | 12 | 11 | 23 | 5 | 23 | 0 | 0 |
| Social Studies | 11 | 9 | 20 | 0 | 19 | 1 | 0 |
| Yoruba | 8 | 6 | 14 | 5 | 14 | 0 | 0 |
| **Total** | **143** | **162** | **305** | **50** | **290** | **11** | **4** |

Third Term: the repository importer deliberately **redistributes** the Third Term sources into 1st/2nd Term (existing owner convention, `jss3ThirdTermRedistribution.ts`); there is no Third Term destination. The original term of every record is preserved in `source_term`. 50 Third-Term topics are in the 305 rows; the remaining Third-Term entries are listed in `topic_inventory.csv` as excluded/held (below).

Inventory records: 345 = 305 importer rows + 9 revision markers + 7 examination markers + 6 exact duplicates + 10 held for owner decision + 8 unconfirmed RTF candidates.

## 3. Automated checks
| Check | Result | Detail |
|---|---|---|
| 14 subjects represented, each with rows in both terms | PASS | Agricultural Science, Basic Science, Basic Technology, Business Studies, Civic Education, Cultural & Creative Arts, English Language, French, Home Economics, Mathematics, Music, Physical & Health Education, Social Studies, Yoruba |
| Subject set equals the 14 subjects of the existing JSS 3 audit | PASS |  |
| All 39 archive files (38 DOC/DOCX + 1 RTF) readable and present in source_reconciliation | PASS |  |
| 38 DOC/DOCX processed by importer (37 yield rows; 3RD TERM CIVIC yields only revision/exam/duplicate entries); RTF handled separately | PASS |  |
| All 38 DOC/DOCX hashes match the repository expected-source manifest | PASS |  |
| order_index is unique and gap-free (1..n) per subject and term | PASS |  |
| Import-ready (subject, term, order_index) unique, matching schema UNIQUE constraint | PASS |  |
| Import-ready rows: school_code=secondary, class=JSS 3, term in {1st,2nd} | PASS |  |
| Import-ready rows all have title, source_file and non-empty source_reference | PASS |  |
| Import-ready JSON and CSV agree (305 rows, same keys) | PASS |  |
| 305 importer rows identical (subject, term, order, week, title) to merged repo audit JSS3_dryrun_inventory.csv | PASS |  |
| No Third Term destination rows and no Computer Studies | PASS |  |
| No row from another class (all JSS 3, source paths under JSS 3/) | PASS |  |
| Unconfirmed Music RTF candidates are not import-ready | PASS |  |

All checks passed: **yes**.

## 4. Sequence and ordering
- `order_index` is contiguous per subject and term; it is the importer's own order (original-term rows in document order, Third-Term rows placed by the importer's strand rules).
- Week labels that go backwards within one source file and destination term (informational; usually multi-part English/PHE documents or Third-Term rows placed by strand):
- BASIC TECH.docx (Basic Technology 2nd Term #14): week "Week 1" follows "Week 4"

## 5. Missing weeks and terms
Weeks not present in any extracted record for that source term, inside the observed week range (this is a source gap or a combined/unnumbered week; it is **not** invented):
- Basic Science, 2nd Term: week(s) 10
- Business Studies, 2nd Term: week(s) 1
- English Language, 2nd Term: week(s) 1
- French, 2nd Term: week(s) 7
- Home Economics, 1st Term: week(s) 3;5;6
- Mathematics, 1st Term: week(s) 7
- Mathematics, 2nd Term: week(s) 1
- Social Studies, 2nd Term: week(s) 1
- Yoruba, 1st Term: week(s) 2

Notable: Mathematics 1st Term week 7 is absent from the source (already known to the repository audit). Home Economics 1st Term is named `WK7-10` and holds weeks 1, 2, 4, 7–10 only. Third-Term scheme-only lines carry no week numbers in the importer map, so Third-Term week gaps cannot be computed.
All three term archives are present. No Computer Studies source exists in this upload (the importer excludes it from JSS 3). Music Third Term has only scheme lines for weeks 7–13 (no lesson text).

## 6. Duplicates and conflicting versions
- Exact duplicate files within the archives: **none** (all 39 SHA-256 values are distinct).
- Standalone `JSS3_Alpha_term_music_Enote.rtf` is **byte-identical** to the RTF in the 1ST TERM archive (SHA-256 `23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8`).
- Exact-duplicate lesson bodies: **6** Third-Term Civic Education rows (weeks 2–7) are identical to First-Term Civic rows; the importer excludes them (listed in the inventory as `excluded_exact_duplicate`). No exact-body duplicates remain among the 305 rows.
- Possible duplicates (same or very similar title within a subject, different bodies — kept, not merged; teacher review):
- Basic Science / 1st Term #10 `FAMILY LIFE EDUCATION [i]` (Basic science.docx)
- Basic Science / 1st Term #11 `FAMILY LIFE EDUCATION [ii].` (Basic science.docx)
- Basic Technology / 1st Term #3 `processing wood` (BASIC TECH.docx)
- Basic Technology / 1st Term #4 `processing of wood` (BASIC TECH.docx)
- Basic Technology / 2nd Term #1 `revision` (basic tech.docx)
- Basic Technology / 2nd Term #9 `revision` (basic tech.docx)
- Civic Education / 1st Term #1 `Review of last term work` (JSS 3 CIVIC (E NOTE).docx)
- Civic Education / 2nd Term #1 `Reviewed of last Term’s work` (js 3 civic.docx)
- Civic Education / 2nd Term #2 `VOTER EDUCATION` (js 3 civic.docx)
- Civic Education / 2nd Term #3 `VOTER EDUCATION` (js 3 civic.docx)
- English Language / 1st Term #11 `INFORMAL LETTER` (js 3 english.doc)
- English Language / 2nd Term #1 `CONSONANT CONTRAST /t/ and /s/` (js 3 english.docx)
- English Language / 2nd Term #5 `CONSONANT CONTRAST /Z/ AND /S/` (js 3 english.docx)
- English Language / 2nd Term #8 `INFORMAL LETTER` (js 3 english.docx)
- English Language / 2nd Term #11 `FORMAL LETTER` (js 3 english.docx)
- English Language / 2nd Term #12 `VOWEL /ӕ/  and /ӡ:/` (js 3 english.docx)
- English Language / 2nd Term #18 `VOWEL /ᴐ:/ AND /ᴐ/` (js 3 english.docx)
- French / 1st Term #4 `Exprimer la duree. Dire ce que l’ona fait depuis le debut du cours, de` (FRENCH Jss3.docx)
- French / 1st Term #6 `Exprimer la duree. Dire ce que l’on a fait depuis le debut du cours, d` (FRENCH Jss3.docx)
- French / 2nd Term #3 `Raconter sa journee` (FRENCH  js 3.docx)
- French / 2nd Term #4 `RACOTER SA JOURNEE` (FRENCH  js 3.docx)
- Music / 2nd Term #9 `TRANSPOSITION` (music.docx)
- Music / 2nd Term #10 `TRANSPOSITION` (MUSIC.docx)
- Physical & Health Education / 1st Term #3 `COMBINED EVENTS` (PHE JS 3.docx)
- Physical & Health Education / 2nd Term #1 `COMBINED EVENTS` (P H E JS_3.docx)
- Social Studies / 1st Term #3 `CONFLICT` (JS 3 SOCIAL STUDIES.docx)
- Social Studies / 2nd Term #1 `CONFLICTS` (social studies.docx)
- Social Studies / 2nd Term #7 `ECONOMIC REFORM MEASURES I` (social studies.docx)
- Social Studies / 2nd Term #8 `ECONOMIC REFORM MEASURES II` (social studies.docx)
- Yoruba / 2nd Term #3 `AKORI EKO: EYAN` (YORUBA  JS 3.docx)
- Yoruba / 2nd Term #6 `AKORI EKO: EYAN` (OMEGA TERM YORUBA JS3.docx)
- Conflicting versions: all 38 DOC/DOCX files match the SHA-256 recorded in `docs/jss3/batch2-close/F_INTEGRATION/EXPECTED_SOURCES.csv`, including `JSS 3 MATHEMATICS.docx` (the repo-audited nested-ZIP version `861fa300…`). The later 2023 loose-folder Mathematics copy discussed in `JSS3_RECONCILIATION.md` is **not** in this upload. No conflicting version arrived.

## 7. Examination-preparation classification
JSS 3 includes examination preparation, so revision/examination weeks are kept distinct from teaching content. Classification is by title keyword (`revision`/`review`/`recapitulation` → revision; `exam`/`past question`/`JSCE` → examination_preparation) and by the importer's Third-Term classification. Importer rows: 290 instructional, 11 revision, 4 examination_preparation. Excluded Third-Term markers: 9 revision, 7 examination (scheme-only lines or very short markers with no lesson text).
**No standalone JSS 3 examination-preparation curriculum (JSCE/BECE past-question bank or a dedicated exam syllabus) is in the archives.** Only scheme revision/exam weeks exist. This is a content gap against the "examination preparation" requirement and needs an owner decision. Titles flagged `revision` that carry substantial body text (for example CCA "REVIEW OF CHORD AND TRIADS", ~6.8k characters) are teaching-like; the keyword heuristic is a proposal for owner/teacher confirmation.

## 8. Unresolved / not claimed complete
**This package is NOT claimed complete.**
1. Music 1st Term, Alpha-term source: the importer rejects RTF. A scratch LibreOffice DOCX conversion of the RTF yields **8** candidate weekly topics (weeks 1–8: Revision exercise; Construction of scales A♭/D♭/G♭; Minor, augmented and diminished intervals; Simple and compound time; Terms and signs; Life and works of Schubert and Sam Akpabot; Melody writing; Musical forms). They are in `topic_inventory.*` as `rtf_candidate_unconfirmed` and in `import-ready/unconfirmed/`, **not** in the import-ready 305. The converted DOCX the repository expects (`JSS3 Alpha term music Enote.docx`, sha256 `2556cd70…`) was not supplied; the scratch conversion hash differs (`5fbee00e…`), so provenance is unverified.
2. 10 entries held for owner decision (importer manifest holds and two held Third-Term rows):
- Basic Technology | 1st Term | BASIC TECH.docx | week week 11 | scale drawing
- Basic Technology | 1st Term | BASIC TECH.docx | week week 12 | simple blue print reading
- Business Studies | 2nd Term | business_studies JSS3.docx | week WEEK 4 | Book – keeping ethnics
- Business Studies | 2nd Term | business_studies JSS3.docx | week WEEK 8 | Display
- Business Studies | 2nd Term | business_studies JSS3.docx | week WEEK 9 | Types of Display
- Business Studies | 2nd Term | business_studies JSS3.docx | week WEEK 10 | Printers correction signs / speed development
- Mathematics | 2nd Term | BASIC 9 MATHEMATICS E-NOTE.docx | week WEEK 4 | Statistics II
- Physical & Health Education | 1st Term | PHE JS 3.docx | week WEEK 5 | Practical demonstration of basic skills of hockey
- Physical & Health Education | 3rd Term | PHE.docx | week 3 | Practical on Taekwondo
- Yoruba | 3rd Term | OMEGA TERM YORUBA JS3.docx | week scheme | AKANLO EDE
3. Week gaps listed in section 5 (Mathematics wk 7 etc.), and Third-Term scheme-only lines (revision/examination) with no lesson text.
4. No JSS 3 examination-preparation content beyond scheme revision/exam weeks (section 7).
5. 13 rows have very short source text (<60 chars; importer warning) — scheme-style rows, not full lessons.
6. Content correctness, subject-expert approval and the teaching-sequence decisions for redistributed Third-Term topics are **not** verified here.

## 9. Existing project validation and tests
Environment: Node 22.23.5, dependencies installed from the npm registry (`xlsx` is hosted on `cdn.sheetjs.com`, blocked by the sandbox proxy, so `npm ci` could not run; only importer dependencies were installed in a scratch directory and symlinked; no lockfile or `package.json` change).
- Importer dry-run on the three archives: parsed **305** rows from 37 files; subjects 14; **exit 1: audit BLOCKED by 1 unsupported file (RTF)** — identical outcome to the repository's own 2026-11-29 audit.
- `tests/jss3-topic-inventory.test.mts` (existing, reads committed audit CSVs): **8/8 pass**.
- `tests/jss3-first-term` (14/19 pass), `jss3-second-term` (26/35 pass, 1 skipped), `jss3-third-term` (19/28 pass), run with `JSS3_*_ROOT` pointing at the extracted terms. All failures are `real sources:` tests or one static assertion. The `real sources:` tests fail here because of this upload: they run the importer on a single term root and expect exit 0, 313-row baselines and the converted Music DOCX, so the RTF block and the pinned older counts fail them. One static assertion (`jss3-third-term` #19, a regex over `ingestTopics.ts` source) fails against unchanged repository code; it is independent of this PR, which changes no code.
- `tests/jss3-pending-entries-1f-r3` and `jss3-phe-marker-1f-r5`: could not run in this sandbox (`SyntaxError`/ES module resolution in the partial dependency install). Not claimed as passed.
- This PR's own automated checks (section 3) were run by `tools/build_incoming_package.py` + `tools/make_reports.py`.
- Import-ready records were compared field-for-field to the importer's in-memory `Row` objects (dumped from the unmodified importer through a temporary scratch copy that was deleted) and to the committed repository audit inventory.

## 10. Safety statement
No production or staging database was accessed; no credentials other than a GitHub token for this branch push were used; no migrations, seeds, imports (`--yes`) or deployments were run; no existing curriculum record or other agent's directory was modified.
