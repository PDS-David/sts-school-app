# Primary 3 / Primary 6 archive findings — 30 November 2026

**Stacked on:** PR #1111 (head `f58855406ccc46d0dbc15ff1985d6658d72730ec`).

## Source access
- `lmis.nerdcportals.com.ng` (including `/pry_3/`, `/pry_4/`, `/pry_6/`) was **not reachable** from the build sandbox (DNS failure; the web fetch tool was blocked by bot detection). No revised-NERDC Primary 3 or Primary 6 PDF was retrieved, so **no NERDC URL, edition or page evidence is added** and the NERDC coverage report is unchanged (Primary 3: 0/13, Primary 6: 0/16 discovered).
- Fallback used as instructed: the two supplied archives. Their SHA-256 values equal those already in `PRIMARY1_6_SOURCE_INVENTORY.json`:
  - Primary 3 `cdc7c24e669cc464b8a8d37389c4f4f997df5446b0162a33f9fefbe8c22b61f3`
  - Primary 6 `59d6cbebc0542f5d6edded151c18499658c101a208fc6c362bec2a2645d2a466`

## What the archives are
School-supplied legacy e-notes/schemes of work (nested term ZIPs dated 2023-07-30). They are **not NERDC-published documents** and carry no edition. They use legacy subjects (Civic Education, Social Studies, Agricultural Science, Home Economics, Basic Technology, ICT) and have **no** Nigerian Languages, CRS/IS, Nigerian History, Arabic or French material.

## Result
- 56 unique documents (27 Primary 3, 29 Primary 6) after hashing; 404 topic rows extracted heuristically (`TOPIC_LINES`, `WEEK_LINES` or a numbered-TOC fallback). Extraction is marked `HEURISTIC_MAY_BE_PARTIAL` and every row is `UNREVIEWED` / `NOT_MAPPED`.
- Slot crosswalk: Primary 3 has 6 of 13 slots with a same-named legacy candidate and 7 with none; Primary 6 has 8 of 16 with a candidate and 8 with none. Candidates are `LEGACY_ARCHIVE_CANDIDATE_NOT_NERDC_VERIFIED`; `nerdc_source_verified` is `NO` throughout.

## Identity defects found (filename/folder alone was not trusted)
1. Primary 3 folder `2nd Term`, file `PRY 3 HOME ECONS 2ND TERM.docx` (`6a5c128f…`): the document's own heading reads **THIRD TERM HOME ECONOMICS PRIMARY FOUR**. It is a Primary 4 Third Term note, misfiled. Excluded from any slot.
2. Primary 6 Basic Technology `PRY 6 BASIC TECH 3RD TERM.docx` / `BASIC TECH BASIC SIX.docx` (`3e804bf4…`) has **text identical** to the Second Term file (`b3e96c19…`) despite different bytes. Third Term Basic Technology content is therefore not actually present.
3. Other documents lack a term, class or subject statement in their opening text (`NO_*` flags in the identity CSV); those need manual review.

## Not done / still blocked
Official Primary 3 and Primary 6 revised NERDC PDFs; their hashes, editions, page references and topic/outcome extraction; Nigerian Languages, CRS/IS, Nigerian History, Arabic and French for both classes. Source discovery, fingerprint verification, extraction, review approval, lesson implementation and student access remain separate and unmet for Primary 3 and Primary 6. No production imports or database writes were made.

## Reproduce
`python3 scripts/build-p3-p6-archive-register.py <BASIC_THREE.zip> <BASIC_SIX.zip>` then `python3 scripts/build-p3-p6-archive-crosswalk.py` (needs LibreOffice). Source documents are not committed.
