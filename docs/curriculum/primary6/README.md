# Primary 6 legacy curriculum — MVP reconciliation

**Scope:** Primary 6 only. This workstream begins with a read-only source and live-data baseline. It does not import, rewrite or delete legacy topic rows, stage NERDC packages, or activate a new curriculum.

## Verified starting facts

- Original source archive: `BASIC_SIX-20260507T065850Z-3-001.zip`
- Archive SHA-256: `59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466`
- Archive size: 55,517,998 bytes; 56 ZIP entries.
- The source hash register lists 53 Primary 6 Word-document members, representing 29 distinct document hashes. Duplicate copies are preserved in the register and will not be counted as additional source lessons.
- The existing production database contains 239 Primary 6 legacy topics across 10 subjects, 27 subject/term pairs and 28 subject/term/source-file buckets. This was checked read-only on 25 December 2026. The three terms contain 78 First-Term, 83 Second-Term and 78 Third-Term topics.
- The 2025 revised NERDC source-status register still marks all 16 Primary 6 subject/option rows as not retrieved. Legacy Basic Six sources must not be relabelled as revised NERDC material.

## Existing production shape

The live Primary 6 curriculum has topic rows in all three terms for English Language, Basic Science and Technology, Computer Studies, Cultural & Creative Arts, Mathematics, Physical & Health Education, and Social Studies. Home Economics is represented in Third Term only. Agricultural Science has First and Third Term rows. Civic Education has all three terms. The two incomplete subject/term areas are Agricultural Science — Second Term and Home Economics — First and Second Terms.

This is an inventory, not a claim that every cell is complete or that every short source reference contains a complete lesson. Source gaps and weak/heading-only records must be inspected against the original archive before any student-delivery exclusion is made. A read-only database query identified 23 topic rows whose source references are shorter than 60 characters; these are registered in `P6_SHORT_SOURCE_REFERENCES_20261225.csv` for exact source-context inspection. Short length alone is not a reason to hide a topic.

## Delivery rules

- Preserve all source-backed teaching and the existing 239 production rows.
- Do not use a generic minimum-character threshold to suppress topics.
- Do not fabricate missing source cells or borrow material from another class.
- Keep the revised NERDC curriculum separate and reference-only unless its own grade-specific source is retrieved, fingerprinted and reviewed.
- No production writes, imports, migrations, curriculum activation or deployment are part of this initial audit.

## Verification

`scripts/verify-primary6-source-archive.py` verifies the exact outer archive fingerprint, ZIP CRC integrity, all 53 registered Word-document paths and hashes, and each nested term ZIP. The workflow emits a machine-readable evidence report.
