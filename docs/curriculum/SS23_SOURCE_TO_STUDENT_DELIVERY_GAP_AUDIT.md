# SS2 / SS3 source-to-student-delivery gap audit

**Audit date:** 2026-11-30  
**Scope:** read-only inspection of the committed source registry, package directories, loader and student-delivery tests.  
**Safety:** no production database query/write, import, merge or deployment was performed.

## Executive finding

The source inventory is materially broader than the implemented student-delivery catalogue. The registry contains 100 source members covering 21 assigned subject slugs in each of SS2 and SS3. The loader currently registers only seven SS2 instructional subjects and two SS3 exam-preparation subjects. Those nine package files are not release-ready: their package state is PENDING, and the student-delivery regression tests explicitly assert that SS2 and SS3 currently expose no student subjects or units.

Therefore, source presence and package existence must not be represented as student availability. SS2/SS3 remain blocked from the first student release until the required packages are built, independently verified, approved, and exposed through student delivery.

## Source inventory

| Class | Source members | Subject slugs represented | Term availability |
|---|---:|---:|---|
| SS2 | 61 | 21 | T1–T3 represented, with the subject-term exceptions below |
| SS3 | 39 | 21 | T1–T2 only; the third-term archive is empty |

The canonical subject-slug set recorded for both classes is:

Agricultural Science, Biology, Bookkeeping, Catering Craft, Chemistry, Civic Education, Commerce, Data Processing, Economics, English, Financial Accounting, Food and Nutrition, French, Further Mathematics, Geography, Government, Literature, Mathematics, Physics, Technical Drawing and Yoruba.

The source registry's filename/header assignment is not itself proof that every document is a complete or distinct curriculum source. The archive revalidation also records duplicate, class-header, term and version discrepancies.

### Source-term exceptions and holds

- **SS2 Catering Craft:** only Second Term is present; First and Third Terms have no source members.
- **SS2 Technical Drawing:** Second and Third Terms are present; First Term is absent.
- **SS2 Food and Nutrition:** the First-Term-folder member is byte-identical to a Second-Term-folder member and its internal heading identifies Second Term. A distinct First-Term source is not established.
- **SS2 Bookkeeping:** First- and Second-Term substantive text is near-identical apart from the term marker; do not certify distinct Second-Term teaching without a content comparison.
- **SS2 Geography:** the Second-Term file is in the SS2 archive folder but its internal header says SS3. It must not be certified as SS2 until resolved.
- **SS2 source versions:** the revalidation records unresolved version differences for Second-Term Economics and Third-Term Further Mathematics. Both identities must be retained and compared before selecting an authoritative version.
- **SS3 Catering Craft and Technical Drawing:** only Second Term is present.
- **SS3 Food and Nutrition:** only First Term is present.
- **SS3 Literature:** First- and Second-Term members are byte-identical; a distinct Second-Term curriculum is not established.
- **SS3 Bookkeeping:** First- and Second-Term substantive text is near-identical apart from the term marker; distinct term coverage is not established.
- **SS3 Mathematics and Economics:** source-version discrepancies remain unresolved.
- **SS3 Third Term:** the archive has zero document members. Do not invent or infer SS3 Third-Term content.

Full member-level identities and source anomalies remain in `backend/src/db/ss23/sourceRegistry.json`, `docs/ss23/sources/SOURCE_ASSIGNMENTS.csv` and `docs/ss23/sources/REVALIDATION_20261117.md`.

## Package and loader reconciliation

| Class / mode | Registered packages | Source subject slugs | Source subjects without a package |
|---|---:|---:|---:|
| SS2 / INSTRUCTIONAL | 7 | 21 | 14 |
| SS3 / EXAM_PREPARATION | 2 | 21 | 19 |

**Existing SS2 packages:** Agricultural Science, Biology, Chemistry, Civic Education, Government, Mathematics and Physics.

**Existing SS3 packages:** Agricultural Science and Biology only.

The other SS2 source subjects without packages are Bookkeeping, Catering Craft, Commerce, Data Processing, Economics, English, Financial Accounting, Food and Nutrition, French, Further Mathematics, Geography, Literature, Technical Drawing and Yoruba.

The other SS3 source subjects without packages are Bookkeeping, Catering Craft, Chemistry, Civic Education, Commerce, Data Processing, Economics, English, Financial Accounting, Food and Nutrition, French, Further Mathematics, Geography, Government, Literature, Mathematics, Physics, Technical Drawing and Yoruba.

Do not expand the loader by adding slugs alone. Each subject needs a schema-valid package, source-term reconciliation, supported week/topic mapping, practice and answer review, explicit delivery mode, provenance/reuse disposition, implementation and verification evidence, and student-route tests.

## Existing package quality state

The seven SS2 package files report `package_status: PENDING`. Their units remain draft/deferred rather than implementation-verified. The sampled package summaries also show unresolved or partial coverage, not a complete source-to-topic reconciliation.

The two SS3 package files report `package_status: PENDING`. SS3 packages must remain `EXAM_PREPARATION` only. A source lesson must not be converted into new SS3 instruction; exam-preparation units require evidence that the underlying learning was previously taught in SS1/SS2. The existing Biology package explicitly retains unresolved items where prior learning is not established.

## Student delivery gate — verified code behavior

`backend/src/db/ss23/studentDelivery.test.ts` currently verifies that:

1. the loader exposes only the seven registered SS2 and two registered SS3 packages;
2. current pending SS2/SS3 content produces no student subjects or units;
3. an approved-looking fixture can be delivered only after package, unit, provenance, reuse and asset gates are satisfied;
4. package-level open items block student discovery and unit delivery;
5. SS2 and SS3 retrieval remains class-separated; and
6. student projections omit model answers, explanations, marking guides and provenance.

This is correct fail-closed behavior. Do not weaken it to make draft material appear to students. The release work must satisfy the gates.


## 30 November production cross-check

The read-only production database snapshot independently confirms **zero live topic rows for SS2 and zero for SS3**. Repository package files are not production curriculum records.

All nine package files currently present also have `package_status: PENDING`, with every recorded open item marked as delivery-blocking:

| Package | Open items | Blocking |
|---|---:|---:|
| SS2 Agricultural Science | 47 | 46 |
| SS2 Biology | 7 | 7 |
| SS2 Chemistry | 4 | 4 |
| SS2 Civic Education | 7 | 7 |
| SS2 Government | 7 | 7 |
| SS2 Mathematics | 9 | 9 |
| SS2 Physics | 3 | 3 |
| SS3 Agricultural Science | 9 | 9 |
| SS3 Biology | 4 | 4 |

The Agricultural Science count above is from its package-level open-item list; the independent source-inference issue is tracked separately. All nine packages remain in PENDING state, so none is eligible for production import at this point.

## Required completion sequence

1. Finish the Agricultural Science subject-inference regression fix and retain its tests.
2. Build a class/subject/term source crosswalk for every SS2 subject, explicitly resolving duplicate and misattributed source members.
3. Implement and verify the 14 missing SS2 subject packages, while repairing and completing the seven existing packages.
4. Build SS3 exam-preparation packages for all 21 subjects only where prior-learning evidence and source material support them; retain missing/unsupported terms as explicit holds. No SS3 T3 content is available in the supplied archive.
5. Resolve the four source-version differences and SS2 Geography class-header mismatch without discarding either source identity.
6. Complete independent content, answer, rights/reuse, asset and mode verification.
7. Run student-route checks for every approved subject, then a complete SS2/SS3 end-to-end delivery suite.

## Release decision

**SS2: NOT READY. SS3: NOT READY.** This is a source-to-loader and student-delivery gap, not a production import instruction. The overall first student release remains all 12 classes and all subjects; no partial release is authorized by this audit.
