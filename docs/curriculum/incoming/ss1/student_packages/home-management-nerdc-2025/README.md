# SS1 Home Management — October 2025 NERDC source-backed candidate package

**Status: source-topic package drafted; school offering and term/week allocation remain unconfirmed.**

## Official source provenance

- Issuer: Nigerian Educational Research and Development Council (NERDC).
- Curriculum: *New Revised Home Management Curriculum*, SSS 1, October 2025.
- Official PDF: https://lmis.nerdcportals.com.ng/sss_1/necurrdc/27.pdf
- File size: 2,348,702 bytes.
- SHA-256: `579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633`.
- PDF page count: 60.
- Table of contents: physical PDF pages 12–13.
- Topic curriculum pages: physical PDF pages 14–59, corresponding to printed pages 1–46.
- Verified topic count: 38 (not 46; 46 is the final printed topic page number).
- Verified performance-objective locator count: 172.
- The original 17-row topic/outcome index is an index/reconciliation aid, not the full topic or objective total.

## Package contents

- 38 original lesson drafts, one for each official topic.
- `TOPIC_REGISTER.csv`: 38 topic rows with printed and physical page locators and objective counts.
- `OBJECTIVE_REGISTER.csv`: 172 stable IDs, one for each numbered performance objective, with page and item locators. The source wording is not reproduced.
- `TOPIC_ALIGNMENT.csv`: school term/week and offering status remain unassigned/unconfirmed.
- `EVIDENCE_COMPLETION_REGISTER.csv`: 172 rows, initially `not_assessed`.
- `ASSESSMENT_BANK.md`: one draft assessment prompt per topic with marking guidance.
- `COVERAGE_GAP_REPORT.md`: school offering and approval gates.

The objective register is a locator/evidence register, not a verbatim or paraphrased reproduction of the source objectives. Subject-lead review must confirm that the original objectives are explicitly covered by lesson outcomes and assessments before sign-off.

## Source extraction and limitations

The source-extraction workflow downloads the official PDF, verifies exact byte size and SHA-256, checks the 60-page count, and extracts page-ordered text. The source-review artifact includes the verified PDF and text extraction for seven days. Text extraction does not preserve all diagrams, colours, page geometry or table relationships; rendered-page inspection remains required for final approval.

## School offering and alignment

Home Management is not confirmed as an active SS1 school offering in the current subject disposition register. No school scheme of work or term/week allocation is available for this package. NERDC topic order is not treated as a school timetable. All 38 topics remain unassigned to a school term/week until the school confirms the subject pathway and timetable.

## Teaching safeguards

- Use fictional and inclusive family examples; do not ask learners to disclose private household circumstances.
- Cooking, textiles, sewing and equipment activities require age-appropriate tools, supervision and safety checks.
- Nutrition content is general education, not individual medical advice.
- Consumer-rights lessons should use current official guidance from the Nigerian Federal Competition and Consumer Protection Commission (FCCPC): https://fccpc.gov.ng/
- No commercial brand is endorsed; consumer examples should be fictional or generic.

## Approval gates

1. Confirm whether the school offers Home Management in SS1 and identify the subject lead.
2. Approve a term/week scheme; do not infer one from PDF page order.
3. Review all 172 source-objective locators against the original performance-objective column and map them to lesson outcomes and assessment tasks.
4. Review factual accuracy, practical safety, resources and assessment rubrics.
5. Complete teacher evidence and sign-off before any import or student-facing release.

No teacher approval, production import, database write, deployment or student-facing release is claimed.
