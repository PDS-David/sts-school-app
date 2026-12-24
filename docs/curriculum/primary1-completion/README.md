# Primary 1 curriculum source reconciliation

**Repository baseline:** `c3e17d8c4f340545241651ae53479d79f44d0412` (master, 24 Dec 2026)  
**Scope:** source and topic inventory only; no production writes, imports, migrations, activation, approval changes or deployment.

## Findings

- The revised NERDC register has **13 source entries**, representing **10 distinct subject categories**: nine required categories (two of which are choice-based) and one optional Arabic category.
- The 13 bundles contain **178 ordered topic records**: English 24, Mathematics 19, Basic Science 11, PHE 9, CRS 11, Islamic Studies 6, Nigerian History 6, Social and Citizenship Studies 17, CCA 16, Arabic 5, Hausa 23, Igbo 14 and Yoruba 17.
- The two choice groups are **one Nigerian language** (Hausa, Igbo or Yoruba) and **one religious-study option** (CRS or Islamic Studies). Arabic is optional. These are not 13 simultaneously compulsory subjects.
- All 178 source records state `NOT_SPECIFIED` for school-term allocation. The topic register preserves source sequence, theme, TOC page, physical page where recorded and learning outcome; it does not invent terms.
- The current production snapshot separately records **11 legacy subject labels and 220 live Primary 1 topic rows**. These are not the revised NERDC subject list and must not be silently renamed, merged, deleted or downgraded.

## Primary 1 legacy/alternative-scheme evidence

The committed Primary 1–6 source hash register contains **39 Primary 1 source-file entries** across the older scheme, and the read-only live source crosswalk maps **220 live Primary 1 topic rows** into 11 legacy subject labels. The class/term/source-file crosswalk and hashes are preserved in the existing repository evidence. The 39 source-file entries are copied to `ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_INVENTORY.csv`; live term/subject counts are in `ALTERNATIVE_SCHEME_PRIMARY1_COVERAGE.csv`.

**Original former-scheme archive now verified:** `BASIC ONE-20260507T065845Z-3-001.zip`, SHA-256 `ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0`. It contains 42 entries: 39 top-level document entries and three nested term ZIPs. The nested ZIPs contain 30 distinct document binaries; the top-level files are the same 30 binaries plus nine exact duplicate copies. Text extraction found 232 readable former-scheme topic/lesson headings (79 first term, 75 second term and 78 third term). The original archive audit and term-by-term source/live reconciliation are documented in `ALTERNATIVE_SCHEME_PRIMARY1_ARCHIVE_AUDIT.md` and `ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_RECONCILIATION.md`.

The 220 live records are not proof that all source topics are represented. First-term English (10 source headings vs 2 live rows), Basic Science (10 vs 2) and CCA (6 vs 1) have substantial gaps in the existing crosswalk. Additional source quality issues include an unreadable second-term Mathematics document, an unreadable third-term Basic Science document, and a third-term file labelled PHE that is actually a byte-identical Computer Studies file. These are explicitly excluded from unsupported inference.

## Source provenance and limitations

The 13 topic bundles are already committed under `docs/curriculum/nerdc-source-material/`. The bundle records preserve September 2025 edition, source binary byte count/hash and extracted topic source material. Most bundle locators are owner-upload references without an original NERDC portal document number/URL; this limitation remains explicit. These are source/topic blocks, not learner-ready lessons or assessments.

## Delivery status

This reconciliation does **not** claim that AI lessons, practice assessments or authenticated student delivery have been verified for the 178 revised NERDC topics. The current NERDC intake register explicitly records no complete lesson package, no verified assessment package and no source-backed student delivery for these entries. No NERDC topic has been activated or added to production. Existing approved legacy Primary 1 content remains approved and untouched.

The current learning architecture uses the existing `/learning` routes and a filtered student-subject projection; Primary 4 has a dedicated source-delivery resolver, while this inspection found no Primary 1-specific resolver. A separate implementation and disposable-database integration test are still required before these revised NERDC topics can be retrieved by students. This PR is a source-grounded inventory checkpoint, not a declaration of curriculum completion.

## Files

- `NERDC_PRIMARY1_TOPIC_REGISTER.csv`: all 178 source topics in source sequence.
- `NERDC_PRIMARY1_SOURCE_INVENTORY.csv`: 13 source bundles, requirement/choice metadata, hashes and source locators.
- `PRIMARY1_COVERAGE_MATRIX.csv`: NERDC subject categories compared with legacy production labels and counts.
- `ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_INVENTORY.csv`: 39 legacy source-file hash-register entries (not re-extracted from the absent archive).
- `ALTERNATIVE_SCHEME_PRIMARY1_COVERAGE.csv`: legacy live topic counts by subject and term.\n- `ALTERNATIVE_SCHEME_PRIMARY1_ARCHIVE_AUDIT.md`: exact uploaded archive fingerprint, duplicate audit, source-heading totals and source quality issues.\n- `ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_RECONCILIATION.md`: source-versus-live term coverage and unresolved topic differences.
- `PRIMARY1_EXCLUSIONS.md`: exclusions and non-inference rules.
