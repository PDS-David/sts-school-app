# Primary 1–6 source gaps and owner decisions

**Audit source:** `docs/curriculum/primary1-6/PRIMARY1_6_COVERAGE_BASELINE.csv`  
**Audit date:** 2026-11-30 review of the committed 2026-11-18 inventory  
**Scope:** 198 subject/term cells (11 seeded subjects × 3 terms × 6 classes).

## Important interpretation

**Owner decision recorded 30 November 2026:** all 11 subjects in the existing Primary subject list are officially offered in every Primary class (Primary 1–6). No subject-scope exclusion is permitted for these 11 subjects in any of the six classes.

Therefore all 28 blank cells listed below are confirmed **authoritative source-recovery gaps**, not optional subjects and not candidates for a "not offered" decision. Locate the original class/subject/term curriculum or obtain a replacement source explicitly approved by the owner. Do not invent topics or silently reuse a different class/term source.

## 28 cells with no retained source or baseline rows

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

These 28 cells are now confirmed source gaps because the owner has confirmed that all 11 subjects are officially offered in every Primary class. Recover the exact class/subject/term source or obtain an owner-approved replacement; do not create substitute topics without authoritative approval.

## Four cells blocked by two unresolved cross-class duplicate groups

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

- The 28 confirmed missing-source cells remain unresolved and must be recovered; no scope exclusions are allowed.
- The four duplicate-attribution cells remain blocked.
- The Primary 1 recovery parser tests have passed; the recovered source blocks still require content review and live delivery verification.
- Existing Primary topic-row counts do not prove source completeness, content quality, asset readiness, assessment readiness or student delivery.
- No Primary class is release-ready on this evidence alone.

The first student release remains all 12 classes and all subjects. This audit does not authorize a partial release, a production import, a merge or a deployment.
