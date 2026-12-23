# SS2 NERDC-to-package crosswalk — initial intake

## Subject matching

- **31** supplied October/September 2025 NERDC PDFs.
- **16** exact subject-name overlaps with the 61-member legacy SS2 source register.
- **1** candidate alias: Citizenship and Heritage Studies ↔ Civic Education; owner confirmation required.
- **14** subjects have no exact legacy source match.
- **7** existing SS2 packages are registered on master; six exact subject overlaps plus the candidate Civic Education alias.

The mapping labels in `manifest.csv` are intake candidates. They do not authorize package slug creation, subject renaming, or source substitution.

## Existing package gaps

The current package register is materially narrower than the 31-document NERDC set. Only Agricultural Science, Biology, Chemistry, Civic Education, Government, Mathematics and Physics have SS2 packages. The other 24 supplied subject PDFs have no corresponding package in `backend/src/db/ss23/subjects/` on the inspected master commit.

Do not create 24 new packages in one bulk operation. First establish canonical subject identity, package schema, subject-specific source provenance, assessment evidence, approval ownership and any existing school-source conflicts. Trade PDFs must remain separate subjects unless the curriculum owner confirms otherwise.

## Agriculture gate

Agricultural Science is the mandated next subject under the live SS23 checkpoint. Its existing package has 19 draft units across three terms, 116 coverage rows (82 SUPPORTED, 25 PARTIAL, 5 UNRESOLVED, 4 MARKER), 47 open items (46 blocking), and remains PENDING. The new NERDC PDF has 27 curriculum table pages in this first-pass page detector; the 27 is a page count, not a unique-topic count.

The immediate audit must compare, page by page:
- NERDC theme, learning outcome and focal competence;
- topic, performance objectives, knowledge/skills and key competencies/values;
- learning activities, resources and evaluation guide;
- school-source week/topic placement and actual lesson body;
- original source assessments, authored supplements, answer accuracy, marking and practical safety;
- diagrams/figures, rights, attribution and approval state.

No revised NERDC term/week allocation is inferred from PDF order. The NERDC PDF's subject topic sequence is not a substitute for the school's three-term scheme.

## Guardrails

1. Do not start Biology before the Agricultural Science gates pass.
2. Do not mark any package approved, implemented, verified or deliverable from document extraction or schema checks alone.
3. Preserve both source versions and record conflicts; do not silently overwrite legacy school content with NERDC content.
4. Keep source-provided assessment questions distinct from authored equivalents and authored answers.
5. Do not reproduce NERDC figures or textbook material in student assets until rights/reuse is cleared.
6. No database changes, production import, deployment, or student release are part of this source-intake PR.

## Agricultural Science — detailed first pass

The 27-topic NERDC contents list and the 19-unit school package are reconciled in `AGRICULTURAL_SCIENCE_RECONCILIATION.md`. The NERDC contents page has a one-page TOC/footer offset for topics 5–27. The existing package has 46 blocking open items and remains PENDING. This source comparison identifies several new or unclear topic areas and five legacy school topics not listed in the NERDC SS2 contents. It does not approve deletion, movement, import or delivery.
