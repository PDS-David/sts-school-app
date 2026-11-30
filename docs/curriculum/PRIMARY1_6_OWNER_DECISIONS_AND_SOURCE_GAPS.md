# Primary 1–6 source gaps and owner decisions

**Audit source:** `docs/curriculum/primary1-6/PRIMARY1_6_COVERAGE_BASELINE.csv`  
**Audit date:** 2026-11-30 review of the committed 2026-11-18 inventory  
**Scope:** historical 198-cell archive crosswalk (11 legacy seeded subjects × 3 terms × 6 classes). This is not the NERDC compliance denominator.

## Important interpretation — superseded legacy audit

The earlier 30 November 2026 assumption that all 11 seeded legacy school subjects were nationally offered in every Primary class has been **superseded by the owner's later instruction to conform Primary 1–6 exactly to the latest applicable NERDC curriculum**. The official NERDC subject lists, grade-level package, cohort/edition applicability and pupil options now govern the release.

The 198-cell / 11-subject matrix below is retained solely as a historical audit of the school's old archives and importer inputs. Its 28 empty cells are **legacy archive source gaps only**; they are not confirmed NERDC curriculum gaps, because several legacy subjects are consolidated, renamed, optional, alternative or not separately offered in the revised framework. Its four duplicate-attribution cells remain historical source-identity holds. Neither the 28 cells nor the four holds may be used as the new NERDC release denominator. Re-map actual source content to exact grade-level NERDC subject/theme/topic/outcome entries before deciding whether any item remains useful.

## Historical legacy archive: 28 cells with no retained source or baseline rows (not NERDC gaps)

| Class | Subject | Term |
|---|---|---|
| Primary 1 | Agricultural Science | 1st |
| Primary 1 | Agricultural Science | 2nd |
| Primary 1 | Civic Education | 2nd |
| Primary 1 | Home Economics | 1st |
| Primary 1 | Physical & Health Education | 3rd |
| Primary 2 | Agricultural Science | 1st |
| Primary 2 | Agricultural Science | 2nd |
| Primary 2 | Basic Technology | 2nd |
| Primary 2 | Home Economics | 3rd |
| Primary 3 | Agricultural Science | 1st |
| Primary 3 | Agricultural Science | 2nd |
| Primary 3 | Basic Technology | 1st |
| Primary 3 | Basic Technology | 2nd |
| Primary 3 | Home Economics | 1st |
| Primary 3 | Home Economics | 2nd |
| Primary 3 | Home Economics | 3rd |
| Primary 5 | Basic Technology | 1st |
| Primary 5 | Basic Technology | 2nd |
| Primary 5 | Basic Technology | 3rd |
| Primary 5 | Computer Studies | 3rd |
| Primary 5 | Home Economics | 1st |
| Primary 5 | Home Economics | 2nd |
| Primary 6 | Agricultural Science | 2nd |
| Primary 6 | Basic Science | 1st |
| Primary 6 | Basic Science | 2nd |
| Primary 6 | Basic Science | 3rd |
| Primary 6 | Home Economics | 1st |
| Primary 6 | Home Economics | 2nd |

These 28 cells record only where the historical legacy archive crosswalk had no source. Do not automatically recover these as separate subjects. First map the relevant learning content and the applicable official NERDC subject/topic/outcome; source or generate missing content only when the NERDC register proves a genuine gap.

## Historical archive identity holds: four cells across two cross-class duplicate groups

### Decision A — Mathematics

| Cell | Source |
|---|---|
| Primary 1, Second Term | `PRY 1 MATHS 2ND TERM.doc` |
| Primary 2, Third Term | `pry 2 mathematics 3rd term.doc` (and its duplicate `_1`) |

The relevant documents are byte-identical across two different class/term assignments. The repository has no owner decision selecting the correct class/term attribution. Both cells remain blocked.

### Decision B — Social Studies

| Cell | Source |
|---|---|
| Primary 2, Third Term | `SOS PRIMARY 2 THIRD TERM.docx` plus `social studies basic 2.doc` and `_1` |
| Primary 6, Third Term | `SOCIAL STUDIES PRY 6 THIRD TERM.docx` plus its `_1` duplicate |

One source file in the Primary 2 and Primary 6 sets is byte-identical across class assignments. The repository has no owner decision selecting the correct class/term attribution. Both cells remain blocked.

**No automatic choice is safe.** Preserve both archive identities and their hashes until the owner confirms the intended class/term source or supplies an authoritative replacement.

## Additional Primary 1 source-parser recovery — CI passed

The exact-hash-bound source-text recovery for three legacy First-Term documents has now passed the focused source-resolution and inventory CI checks. Evidence on PR #1087 head `6118c18ae7ce94f110de69b8b08456c0ab53aa57`: workflow run `46343158342` passed the Primary 1–6 source-resolution and inventory tests plus backend build; workflow run `46343158220` passed the Early Years / Primary 1–3 resolver tests. The tests verify the committed resolver and inventory logic; they do not establish live student delivery.

The recovery applies to these legacy First-Term documents whose historical extraction lost explicit week blocks:

- English Language: 10 recovered source week blocks.
- Basic Science: 9 recovered source week blocks (Week 4&5 is one combined source block).
- Cultural & Creative Arts: 5 recovered source week blocks.

The baseline now marks these as `SOURCE_RECOVERY_IMPLEMENTED_CI_PASSED_PENDING_CONTENT_REVIEW`. The focused Primary 1–6 source audit workflow `46343158342` and Early Years / Primary 1–3 resolver workflow `46343158220` both passed on PR #1087 head `6118c18ae7ce94f110de69b8b08456c0ab53aa57`. The code-level extraction regression is therefore verified; the recovered blocks still require curriculum content review, source scope reconciliation and live student-delivery verification.

## Release effect

- The 28 empty legacy archive cells are historical evidence only; do not treat them as 28 current NERDC gaps.
- The four duplicate-attribution cells remain historical source-identity holds; resolve only if a source is selected for a verified NERDC mapping.
- The Primary 1 recovery parser tests have passed; the recovered source blocks still require content review and live delivery verification.
- Existing Primary topic-row counts do not prove source completeness, content quality, asset readiness, assessment readiness or student delivery.
- No Primary class is release-ready on this evidence alone.

The first student release remains all 12 classes and all subjects. This audit does not authorize a partial release, a production import, a merge or a deployment.
