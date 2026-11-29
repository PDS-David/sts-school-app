# JSS 3 Music, First Term (Alpha term) — RTF reconciliation, 2026-11-29

Stacked on PR #1072 (`audit/jss3-topic-inventory-20261129`). Audit artefacts and a test only: no importer change, no migration, no curriculum record changed, **nothing written to any database, nothing imported.**

## 1. Source and provenance
| Item | Value |
|---|---|
| Supplied file | `JSS3_Alpha_term_music_Enote.rtf`, 11,518,407 bytes |
| RTF sha-256 | `23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8` |
| Repository expected file | `JSS3 Alpha term music Enote.docx`, sha-256 `2556cd7036933ea9e3211652c5fb75054c9fdfd9bc4ee2bf4177f764eab67c3a` (`F_INTEGRATION/EXPECTED_SOURCES.csv`) |
| Relationship | **The RTF is not that DOCX and does not have its hash.** The expected DOCX is still not supplied. |
| Original RTF | Not modified, not committed (hash recorded). |

Not re-verified in this session: the earlier claim (PR #1072 addendum) that this RTF is byte-identical to the RTF inside `JSS_3-20260507T071107Z-3-001.zip`. That ZIP was not available here; only the hash of the supplied file is confirmed.

## 2. Validation of the previous agent's eight rows
Independently re-extracted two ways from the supplied RTF: (A) pandoc directly from the RTF; (B) LibreOffice 24.2.7.2 conversion to DOCX, then python-docx. Both find exactly eight `WEEK` headings (ONE–EIGHT) with **identical titles (8/8)**. The repository importer (`ingestTopics.ts`, dry-run, no database) was then run on the conversion placed under the expected basename in a scratch root; it parsed **8 rows, `JSS 3 / Music / 1st Term`, passed its file audit**, and applied the existing Week 5 title rule (`TERMS AND SIGNS`). The previous agent's eight-row result is confirmed.

| # | Week | Topic title (as in source) |
|---|---|---|
| 1 | WEEK ONE | REVISION EXERCISE |
| 2 | WEEK TWO | CONSTRUCTION OF SCALE A FLAT, D FLAT AND G FLAT |
| 3 | WEEK THREE | Minor, Augmented and Diminished interval |
| 4 | WEEK FOUR | SIMPLE AND COMPOUND TIME |
| 5 | WEEK FIVE | TERMS AND SIGNS |
| 6 | WEEK SIX | LIFE AND WORKS OF FRANZ SCHUBERT AND SAM AKPABOT |
| 7 | WEEK SEVEN | MELODY WRITING |
| 8 | WEEK EIGHT | MUSICAL FORMS |

Row file with per-week normalised body hashes: `JSS3_music_first_term_rtf_rows.csv`.

## 3. Reproducible conversion
`python3 reproduce_music_extraction.py <rtf> [out_dir]` refuses to run unless the RTF hash matches, then converts, extracts both ways, cross-checks, and writes the CSV. Converter: LibreOffice 24.2.7.2. The conversion is **not byte-reproducible**: three runs gave three different DOCX hashes (`cad33d40…` previous agent, `0979719f…` and `ba61af00…` this session), because the DOCX zip carries timestamps. So the converted DOCX hash is informational only; provenance rests on the RTF hash and the extracted text. A representative conversion is kept as `JSS3_Alpha_term_music_Enote.CONVERTED_FROM_RTF.docx`. Its name differs from the importer's expected basename on purpose, and it must not be dropped into an importer `--root` as though it were the repository DOCX.

Fidelity: both embedded pictures survived (RTF has 2 images plus 2 fallback copies; conversion has 2). Notation examples are images, so text-only extraction cannot show them (cf. work gap `WG-MUSIC-W4-EXAMPLE`, Week 4 blank after "e.g", already tracked in the repository).

## 4. Duplicate and conflict checks
- **No duplicate title** against the existing First Term Music rows in the JSS 3 inventory. (Alpha Week 1 `REVISION EXERCISE` shares its title with Second Term Music Week 1 from `music.docx`: different term, file and content, so a title coincidence, not a duplicate.) The three existing First Term Music rows come from the Third Term `MUSIC.docx` (`PERIODS IN MUSIC…`, `TRANSCRIPTION FROM STAFF TO SOLFA-NOTATION`, `TERMS & SIGNS`).
- **Near-name pair, not a duplicate:** Alpha Week 5 `TERMS AND SIGNS` (dynamics, tempo etc.) vs Third Term week 6 `TERMS & SIGNS`. `JSS3_third_term_map.csv` already records the latter as a 19-term glossary with no entry in common, joined to First Term. Owner may still choose to merge.
- Expected First Term Music total once the Alpha rows are confirmed: 8 + 3 = 11. **Final order is whatever the importer's existing redistribution produces; this PR sets no order.**
- **Supplement dependency:** the repository's Music supplement manifests use First Term `order_index` 12 (`MUSIC_MANIFEST.csv`) and 13 (`BATCH2_MUSIC_1ST_MANIFEST.csv`), which presuppose the 8 Alpha rows exist. Music supplements must not be applied to a plan without them.
- Second Term Music (9 original + 2 redistributed) is unaffected.

## 5. Status of the eight rows
`RTF-VERIFIED; NOT IMPORTED`. They are not added to `JSS3_dryrun_inventory.csv`, so the 305-row inventory and its counts stand (the 313 vs 305 explanation is unchanged). **Owner decision needed (one line):** approve importing the Music First Term rows from this documented RTF conversion route (hash-anchored to the RTF), or supply the original `JSS3 Alpha term music Enote.docx`. After approval the importer's RTF blocker still has to be handled narrowly (it rejects any `.rtf` in the audited root); that change and its regression tests are a separate commit.

## 6. Not done here
No production comparison (no database access in this environment). Read-only command to run: `cd backend && npx tsx src/db/topicsCoverageReport.ts --school-code secondary`.
