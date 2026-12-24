# JSS 1 CRS — Call to Repentance validation

**Status:** Targeted lesson content and exact source mapping implemented; repository regression checks cover the source page and student-topic delivery path. Database activation and deployed authenticated student testing remain separate operational steps.

| Check | Result |
|---|---|
| Official source | NERDC New Revised Basic Education Curriculum: CRS, JSS 1, September 2025 |
| Official source URL | https://lmis.nerdcportals.com.ng/jss_1/necurrdc/7.pdf |
| Recorded PDF SHA-256 | 6c465aa9d01935c6956ac897fd91066aa112a6e94b9e926e9e6c3a91b2995f2b |
| Official printed page | 13 |
| Lesson objectives | 4/4 represented |
| Bible account coverage | David; Nineveh; John the Baptist; Jesus Christ |
| Learning activities | 4 |
| Assessment | 6 questions, 20 marks |
| Marking guide | 6/6 |
| Term allocation | Not stated by NERDC; deliberately not inferred |

## Accuracy notes

- The NERDC printed page appears to cite Matthew 1:1–12 for John the Baptist. The lesson records Matthew 3:1–12 as the likely intended passage and explicitly preserves the source discrepancy for teacher awareness.
- The lesson treats repentance as changed conduct, not a formula that erases consequences or requires a harmed person to restore trust immediately.
- Learners are not asked to disclose personal wrongdoing or identify classmates. Sensitive disclosures should follow school safeguarding procedures.
- All teaching explanations, classroom examples, activities and assessment items are original. No textbook passage or answer key is reproduced.

## Remaining technical checks

- The committed JSS1 CRS bundle contains 16 mapped topics and records zero unresolved topics; the exact page-13 Call to Repentance mapping is asserted by the source regression test.
- The targeted activation command stages and activates only the three requested JSS1 packages, including CRS/IRS, and leaves term_id/term_label NULL.
- The repository tests cover the source-to-topic and student-route projections. A live authenticated JSS1 student session still needs to be exercised against the deployed staging API after activation.
