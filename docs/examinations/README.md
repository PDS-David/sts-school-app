# Multi-authority examination registry

This is a planning registry, not a curriculum approval or student-release decision.

## Governing rules

- Planning year 2027 is provisional until owner confirmation.
- Authorities, jurisdictions, pathways, subjects and syllabus versions are separate records. Multiple authorities may serve the same class and year; one authority may publish multiple syllabus versions.
- State examination authorities are keyed by jurisdiction and authority identity. No state, including Lagos, is a universal BECE authority.
- NECO BECE and NECO SSCE pathways are recorded as conditional on school adoption.
- Each syllabus version binds one authority, jurisdiction, pathway, year, subject and version label to exact source evidence and a SHA-256 fingerprint.
- A syllabus source is not verified merely because a URL or search result exists. A verified fingerprint requires the actual official source bytes.
- Curriculum approval, owner release approval and student activation are independent gates. Source verification cannot imply any of them.
- A pathway with pending jurisdiction or adoption cannot be used to finalize subject applicability or a student package.

## Provisional 2027 planning pathways

| Class | Provisional pathways |
|---|---|
| Primary 6 | NECO NCEE; applicable State Common Entrance |
| JSS3 | Applicable State BECE; NECO BECE only where adopted |
| SS3 | WAEC WASSCE; NECO SSCE only where adopted |

The registry deliberately leaves state jurisdiction unresolved and has no syllabus-version records yet. Populate subject mappings only after applicable authorities and official 2027 topic-level syllabus sources are verified.

## Files

- `examination-registry.schema.json`: JSON Schema contract for authorities, jurisdictions, pathways and syllabus versions.
- `examination-registry-2027.provisional.json`: provisional pathways and explicit unresolved owner decisions.
