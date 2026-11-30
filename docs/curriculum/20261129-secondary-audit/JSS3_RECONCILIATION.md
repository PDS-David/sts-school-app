# JSS 3 topic audit and reconciliation — 2026-11-29

Baseline: `master` `5e62674554383b5c3592d421f7d8e8e3d2245b83` (merge of PR #1071).
Scope: JSS 3 only. This PR adds audit artefacts and a test. It changes no importer code, no migration and no curriculum record, and nothing was written to any database.

## Method
- Source: `JSS_3-20260507T071107Z-3-001.zip` (43 archive members, including 3 nested term ZIPs and one Word lock file).
- Tool: the existing importer in dry-run mode (no `--yes`, no database connection):
  `cd backend && node --import tsx src/db/ingestTopics.ts --root <extracted JSS_3> --school-code secondary`
- No parser was rebuilt. The importer's own Third Term redistribution, held-entry and resolution rules were applied unchanged.

## Result
| Item | Value |
|---|---|
| Candidate source files | 38 (as uploaded, excluding the lock file) |
| Topic rows produced | 305 (First Term 143, Second Term 162, Third Term 0 by design) |
| Subjects | 14 |
| Importer outcome | **Blocked** by 1 condition (below). No database changes. |

Counts per subject and term are in `SECONDARY_DRYRUN_COUNTS_BY_CLASS_SUBJECT_TERM.csv` and the row-level inventory with source path is in `JSS3_dryrun_inventory.csv`.

### Third Term
The importer redistributes the Third Term sources into 1st/2nd Term (74 map rows: 50 instructional, 9 revision, 7 examination, 6 exact duplicates of First Term Civic Education, 2 held). See `JSS3_third_term_map.csv`.

## Reconciliation categories
**Existing (repository baseline).** `docs/jss3/STATUS.md` records a full original-source dry run of 313 rows (First 151, Second 162). This run gives 305 (First 143, Second 162). The difference of 8 First Term rows is the Music Alpha Term source: the upload contains only `JSS3 Alpha term music Enote.rtf`, and the importer rejects RTF. The repository expects the converted DOCX (`JSS3 Alpha term music Enote.docx`, listed in `F_INTEGRATION/EXPECTED_SOURCES.csv`), which is not in this ZIP. These 8 rows are therefore **not confirmed**; none were fabricated.

**Missing.** 8 Music First Term rows (above). No other topic is missing relative to the baseline.

**Incomplete / held (not imported).** 8 pending entries held by the importer's own manifest, plus 2 held Third Term entries, for owner approval:
Basic Technology scale drawing (wk 11) and simple blue print reading (wk 12); PHE hockey practical (wk 5); Mathematics Statistics II (wk 4); Business Studies four short entries (wk 4, 8, 9, 10); Yoruba AKANLO EDE (no lesson body); PHE Taekwondo practical (heading only). Full lines: `JSS3_pending_held.txt`.

**Duplicates.** 37 exact byte-duplicate files were ignored by the importer (loose term folders versus nested ZIP copies). 6 Third Term Civic Education rows are exact duplicates of First Term rows and are excluded by the importer.

**Conflicts.** One byte-level version difference: `JSS3 1ST TERM/JSS 3 MATHEMATICS.docx` exists as sha256 `ea25b549...` (loose folder) and `861fa300...` (nested ZIP; this is the hash in the repository manifest). Both versions produce the identical ten Mathematics First Term topics (weeks 1–6, 8–11; **week 7 is absent from the source**). No topic-level conflict was found.

**Hash check against the repository manifest.** 37 of 39 expected sources match; 1 is the Mathematics version difference above; 1 is the missing Music DOCX.

**Class/subject mapping.** All 305 rows are class `JSS 3`; no Third Term label, no Computer Studies subject and no non-JSS-3 path appears. JSS 1, JSS 2 and Primary were not touched.

## Production comparison — not done
No production database access was available, so existing production rows were **not** compared. Per project records, certified production rows are Primary 1–6 (1,450), JSS 1 (348) and JSS 2 (381), and `docs/jss3/STATUS.md` states JSS 3 is not imported. Run the read-only report and share its output to complete this step:
`cd backend && npx tsx src/db/topicsCoverageReport.ts --school-code secondary`

## Blocker before any import
1. Supply `JSS3 Alpha term music Enote.docx` (converted Music source), or approve another route, so the importer audit passes.
2. Owner decisions on the 10 held entries and the Mathematics version.
3. Existing JSS 3 open gaps (`docs/jss3/OPEN_BLOCKERS.csv`, `CONTENT_GAPS_R9_UNCHANGED.csv`) still apply.

## Addendum — source versions (2026-11-29, follow-up review)

### Mathematics 1st Term: the two versions
| | Version in nested ZIP (**repo-audited**) | Version in loose term folder |
|---|---|---|
| Archive path | `JSS 3/JSS3 1ST TERM -20230730T165411Z-001.zip` → `JSS3 1ST TERM /JSS 3 MATHEMATICS.docx` | `JSS 3/JSS3 1ST TERM_/JSS 3 MATHEMATICS.docx` |
| SHA-256 | `861fa30027c84849cffdec80fc09679553d0aa7c0f9c38087229f1681dd88be9` | `ea25b549d4a7f1c8a0ab4583cad3f597153ba010bdeff69da95321118d4eddca` |
| Size / file date | 227,795 bytes / 2020-10-03 | 225,950 bytes / 2023-08-17 |
| Topics produced | 10 | 10 (identical weeks and titles) |

The repository manifest (`docs/jss3/batch2-close/F_INTEGRATION/EXPECTED_SOURCES.csv`, derived from `SEMANTIC_CLOSURE.csv`) is bound to the nested-ZIP hash `861fa300…`. The loose-folder copy is a later edit. A token-level text comparison shows only formatting differences in the binary-notation working lines and one capitalisation change ("Agric"/"agric"); no heading, week or topic differs. **No version has been chosen or replaced.** The existing audited version remains the reference; the owner should confirm whether the 2023 loose copy supersedes it.

### Music Alpha Term (RTF now supplied)
`JSS3_Alpha_term_music_Enote.rtf` (sha256 `23473ea2…e9ee58f7…`, i.e. `23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8`) is byte-identical to the RTF already inside the JSS 3 ZIP, so it adds no new source. The repository's expected converted DOCX (`JSS3 Alpha term music Enote.docx`, sha256 `2556cd7036933ea9e3211652c5fb75054c9fdfd9bc4ee2bf4177f764eab67c3a`) is **still not supplied**. As a scratch-only diagnostic (not committed, not importable, different hash `cad33d40…`) a LibreOffice conversion of the RTF parses as 8 First Term Music rows (weeks 1–8), consistent with the 313 vs 305 difference. These 8 topics remain **unconfirmed and are not in the inventory**.

### Where things are
- Row inventory: `JSS3_dryrun_inventory.csv`; Third Term map: `JSS3_third_term_map.csv`; counts: `SECONDARY_DRYRUN_COUNTS_BY_CLASS_SUBJECT_TERM.csv`
- Source-hash comparison: `JSS3_SOURCE_HASH_COMPARISON.csv` (37 match in both layouts, 1 matches nested ZIP only = Mathematics, 1 missing = Music DOCX)
- Ten held entries (awaiting owner decision, unresolved): `JSS3_pending_held.txt` (8 manifest-pending) plus the two held rows (Yoruba AKANLO EDE, PHE Taekwondo practical) flagged `held` in `JSS3_third_term_map.csv`
