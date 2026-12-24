# Multi-authority examination registry

This is a nationwide planning registry, not a curriculum approval or student-release decision.

## Governing rules

- Planning year 2027 is provisional until owner confirmation.
- Each school has its own school_state_jurisdictions record. The jurisdiction is verified independently; an absent, pending or rejected record cannot resolve a state examination pathway.
- State Common Entrance and State BECE authorities and syllabus versions are resolved against that school's verified Nigerian state code. Multiple state authorities may coexist; no state, including Lagos, is universal.
- National authorities and pathways remain separate from state pathways.
- Authorities, jurisdictions, pathways, school adoptions, subjects and syllabus versions are independent records. Multiple authorities may serve the same class and year; one authority may publish multiple syllabus versions.
- A school may adopt only the pathways it actually uses. NECO BECE and NECO SSCE remain conditional on explicit school adoption.
- Student eligibility is resolved by school, its verified state jurisdiction, class, authority, examination year and explicit school adoption.
- Each syllabus version binds one authority, jurisdiction, pathway, year, subject and version label to exact source evidence and a SHA-256 fingerprint.
- A syllabus source is not verified merely because a URL or search result exists. A verified fingerprint requires the actual official source bytes.
- Curriculum approval, owner release approval and student activation are independent gates. Source verification cannot imply any of them.
- A pathway is not eligible until an official syllabus source is verified and fingerprinted, the syllabus package is approved, applicability is confirmed, the school has adopted it, curriculum approval is recorded and owner release is approved. Student activation remains a separate owner-controlled step.
- Eligibility resolution does not activate student delivery.

## Provisional 2027 planning pathways

| Class | Provisional pathways |
|---|---|
| Primary 6 | NECO NCEE; applicable State Common Entrance |
| JSS3 | Applicable State BECE; NECO BECE only where adopted |
| SS3 | WAEC WASSCE; NECO SSCE only where adopted |

State pathways in the planning registry are templates. The actual authority and jurisdiction must be selected from the requesting school's verified state profile. No official state authority or syllabus is asserted until independently verified.

## Implementation

- backend/migrations/0036_school_state_jurisdictions.sql: independently stores a verified/pending state jurisdiction per school and constrains codes to Nigeria's supported states/FCT; existing schools are not assigned a guessed state.
- GET/PUT /admin/school-jurisdiction and POST /admin/school-jurisdiction/verify: authenticated global-admin operations scoped to the currently selected school; cross-school target mismatches are rejected. Assignment resets verification, and each successful assignment/verification is audited.
- tests/examinations/nationwide-jurisdiction.integration.test.mts: uses a disposable PostgreSQL database to validate migration rollback/recovery, existing-school preservation, authenticated endpoint behavior, tenant isolation, jurisdiction changes and audit metadata.
- backend/src/services/examinationPathwayResolver.ts: school/class/year/jurisdiction/adoption/syllabus-gate resolver. It never activates delivery.
- tests/examinations/nationwide-jurisdiction-resolver.test.mts: proves two different-state schools cannot receive each other's state pathway and national pathways remain separately adopted.
- examination-registry.schema.json: registry contract.
- examination-registry-2027.provisional.json: provisional pathway register.

Populate official state authorities and syllabus versions only after source verification. No production migration, import, pathway activation or student release is authorized by this PR.
