# SS3 examination-preparation: register and source manifest (first increment)

SS3 is examination-preparation only, in every term including Third Term. Owner policy decision (2026-11-30): Third Term may be built on official WAEC/NECO syllabus documents as the basis for syllabus-wide revision, practice and mocks, once those documents are retrieved and fingerprinted. This increment authorizes design and preparation only. It does not open student access, write to production or import curriculum.

## Files
- `SS3_EXAM_PREP_SUBJECT_REGISTER.json`: all 21 SS3 subject slugs from the school archive, with school coverage and examination eligibility recorded separately. No subject is dropped.
- `SS3_SYLLABUS_SOURCE_MANIFEST.json`: examination-board sources found this session, with explicit status. No hashes are claimed.
- `tests/ss23/ss3-exam-prep-register.test.mts`: guards the register, the manifest and the fail-closed delivery gate.

## Status by stage
| Stage | Result |
|---|---|
| Source discovered | 10 official-board URLs recorded (WAEC, NECO, JAMB) |
| Source fingerprint verified | 0 of 10. The sandbox cannot download from these domains |
| Topics extracted | 0 |
| Topics reviewed and approved | 0 |
| Lesson-generation path verified | Not assessed here |
| Assessments verified | 0 |
| Student access verified | 0. The delivery gate correctly exposes no SS3 subjects |

## Findings that need a human
1. **Fingerprints.** Official syllabus files must be downloaded and hashed from a network that can reach waecnigeria.org, neco.gov.ng and jamb.gov.ng, or supplied by the owner.
2. **WAEC Bookkeeping & Office Practice 2022-2025 syllabus** is located but is a scanned image with garbled text. It needs OCR or manual transcription.
3. **NECO syllabus pages** are script-rendered, so syllabus links could not be extracted. **JAMB** returned only third-party mirrors, which are excluded. No official JAMB syllabus was retrieved.
4. **Eligibility** is recorded as evidence found, not confirmed, for 18 subjects and NOT_VERIFIED for Data Processing, Further Mathematics and Technical Drawing. Subject-name mapping is unconfirmed for Mathematics, Financial Accounting and Bookkeeping.
5. The two existing packages declare `exam_targets` of WAEC, NECO and JAMB without any syllabus source. JAMB applicability has not been established.
6. **Economics and Mathematics** source-version discrepancies are still open.

## Not changed
`loader.ts`, `studentDelivery.ts` and the two pending packages are untouched.
