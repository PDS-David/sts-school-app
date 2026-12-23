# SS1 Commerce — revised NERDC student package

- `EVIDENCE_COMPLETION_REGISTER.csv`: 143 objective-level evidence rows, all initially `not_assessed` with subject-lead review pending.
- `ASSESSMENT_BANK.md`: 143 source-objective-led practice prompts across 27 topics; model answers and mark allocations remain pending subject-lead verification.

## Scope and source
This package addresses the October 2025 NERDC Senior Secondary Commerce curriculum. The source is `NERDC-COMMERCE-SS1-curriculum.pdf`, SHA-256 `7ab77dea636ef839c33f0e1755e09f6cde1400958f7eee96fd05fdec2fa35aa8`. Topic pages are PDF 13–39 (printed footers 1–27).

## Package contents
- 27 original student lessons, one per NERDC topic.
- `OBJECTIVE_REGISTER.csv`: all 143 source performance objectives, one row per objective, with stable IDs and source page locators.
- `SS1_COMMERCE_ALIGNMENT.csv`: ordered topic-to-lesson map and source locators.
- `VALIDATION.md`: structural checks, scope limitations and outstanding approval gates.

## Source integrity and alignment
The objective register is transcribed from the source-backed crosswalk in `docs/ss1/sources/nerdc-october-2025/COMMERCE_OBJECTIVE_CROSSWALK.md`. The source intake records visual inspection of all 27 topic pages and matching per-page objective counts. The source TOC uses the wording “Retain Trade” at one locator while the topic page says “Retail Trade”; this package uses the topic-page wording for the lesson title and preserves the source discrepancy in the crosswalk.

## Teaching and assessment
Lessons contain original explanations, examples, learning activities and formative assessment. They are newly authored teaching material, not copied textbook chapters. Examples involving finance, law and digital transactions are for classroom understanding; they do not constitute personal financial or legal advice. Digital-payment and e-commerce practicals use mock data only and must not collect real credentials or money.

## Delivery status
All 27 topic lessons are authored in this branch. This is **not** evidence of approval for student delivery. The October 2025 NERDC source does not assign the topics to a school term/week sequence; therefore no term/week placement is invented. No term/week allocation has been invented. The existing legacy Commerce package has unresolved source-alias and coverage/approval issues. The package remains `PENDING_APPROVAL` until subject-lead/school approval, legacy source reconciliation, objective-level review, assessment-key verification and the relevant package release gates are completed.

No production import, database write, deployment or student-facing release was performed.
