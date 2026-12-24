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

**Archive limitation:** the supplied Library ZIPs available in this session were `nerdc-topic-source-material-complete.zip` (contains the P1 CCA PDF/bundle but no Primary 1 former-scheme archive) and `files (6).zip` (contains Primary 4 Hausa/Igbo/Yoruba PDFs). The former-scheme Primary 1 archive itself was not available to independently re-extract here. Therefore the 39 source-file entries and 220 live topic records are reported from committed repository manifests/crosswalk, not as a fresh ZIP extraction. Do not claim a new binary audit of that missing archive.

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
- `ALTERNATIVE_SCHEME_PRIMARY1_COVERAGE.csv`: legacy live topic counts by subject and term.
- `PRIMARY1_EXCLUSIONS.md`: exclusions and non-inference rules.
