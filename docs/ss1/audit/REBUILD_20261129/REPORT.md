# SS1 read-only audit rebuild — 2026-11-29

**Scope:** SS1 only. Read-only. This audit performed **no production database connection and no writes**, ran **no importer with `--yes`**, and modified no source archive, registry, reviewed package, approval record or importer code.

**Base:** `master` @ `5e62674554383b5c3592d421f7d8e8e3d2245b83` (merge of PR #1071). Branch `audit/ss1-readonly-rebuild-20261129`.

## 1. Headline

| Item | Result |
|---|---|
| Rows cleared for production import: **0** | No row in this audit is approved for import |
| Full SS1 dry-run | **BLOCKED/PENDING** — 1,210 candidate rows, 1,703 blockers |
| Subject packages dry-run individually | 21 (the task text said 20; the registry and `subjects/` hold 21) |
| Subjects whose dry-run passes | 7 — 463 rows in total |
| English | 241 rows, BLOCKED by one unapproved asset (pronunciation audio) |
| Subjects blocked | 14 (incl. English) |

**Status vocabulary used in this report**

- **READY FOR REVIEW** — the existing dry-run reports no blockers for that subject. This is technical readiness only. It is not owner approval, not independent certification, and not permission to import. It also does not mean that no review work remains: the seven passing subjects carry 296 non-blocking open items (section 6, "Non-blocking open items") and, for Agricultural Science, one documented veterinary gate that the package does not enforce.
- **BLOCKED** — the existing dry-run reports one or more blockers.
- **APPROVED FOR IMPORT** — no subject and no row has this status. Establishing it needs an explicit owner decision and a read-only production check, neither of which exists in this audit.

A passing dry-run does not constitute owner approval. The seven passing subjects are READY FOR REVIEW at most. The 463 rows are not approved and not imported.

## 2. Evidence limitations (read first)

1. Only the archive committed at `docs/ss1/sources/SSS1-original.zip` was available. **No comparison with the originally uploaded owner file was possible and none is claimed.**
2. No read-only production database connection was available. **Production duplicate/uniqueness checks have not been run and have not passed.**
3. Dependencies were installed in a scratch copy outside the repository with `xlsx` removed, because the lockfile fetches `xlsx` from `cdn.sheetjs.com`, which this sandbox blocks. The repository's `package.json` and lockfile are unchanged. `xlsx` is not used by the SS1 dry-run or `tests/ss1`.
4. Plan JSON files (full plan ≈ 20 MB) contain extracted curriculum text and are deliberately not committed (see `docs/ss1/sources/README.md`). Plan hashes depend on the extraction path; see `dryrun/PLAN_HASHES.txt`.
5. The earlier lost-workspace summaries were not used as evidence. Every number below was reproduced in this rebuild.
6. I did not diagnose the 11 package-test baseline failures (section 7) beyond recording them.

## 3. Archive and registry checks

Reproduce: `python3 docs/ss1/audit/REBUILD_20261129/check_archive_registry.py` (output in `archive_check_output.txt`, per-member detail in `archive_member_check.csv`).

- Archive SHA-256: `024487129a86c3a89e55293b3ad71b0dfe8b8969ea55bbc64dbfdc17565c9a3e` — matches the identity recorded in `docs/ss1/sources/README.md`.
- Size: 35,828,550 bytes. ZIP integrity test: passed.
- Members: 61. Registry rows: 61. `SOURCE_ASSIGNMENTS.csv` rows: 61.
- Every member found, SHA-256 and byte length match the registry; registry rows equal manifest rows; 0 unassigned members; 0 duplicate member hashes.
- All 61 registry rows still carry `mapping_status = FILENAME_ASSIGNMENT_VERIFY_DOCUMENT_HEADER`. Byte identity does not prove subject mapping, currency, reuse rights or approval (the sources README says the same).

## 4. Dry-run results

Reproduce: `bash docs/ss1/audit/REBUILD_20261129/run_dryruns.sh`. Full output: `dryrun/full_dryrun_stdout.txt`; per subject: `dryrun/subjects/<slug>.stdout.txt`. Command shape (empty environment, no `--yes`):

```
env -i PATH="$PATH" HOME="$HOME" node --import tsx backend/src/db/ingestTopics.ts \
  --root <extracted archive> --school-code secondary --ss1-reviewed --ss1-plan <new file> [--ss1-subject-slug <slug>]
```

The importer only loads the database pool after the audit passes and `--yes` is given, so these runs cannot connect to a database.

**Full run:** `BLOCKED/PENDING; candidate rows 1210`; 1,703 blockers. Per-subject rows sum to 1,210 and per-subject blockers to 1,703, exactly matching.

Blockers by code (full run): INCOMPLETE_COVERAGE 884 · OPEN_ITEM 463 · ASSET_NOT_APPROVED 172 · LESSON_NOT_APPROVED 157 · PENDING_PACKAGE 13 · SOURCE_WITHOUT_COVERAGE 11 · NO_PARSED_LESSONS 3.

| Subject | Dry-run status | Rows | Blockers | Main blockers |
|---|---|---:|---:|---|
| agricultural-science | READY FOR REVIEW | 75 | 0 | — |
| biology | READY FOR REVIEW | 93 | 0 | — |
| bookkeeping | READY FOR REVIEW | 44 | 0 | — |
| catering-craft | READY FOR REVIEW | 61 | 0 | — |
| french | READY FOR REVIEW | 68 | 0 | — |
| literature | READY FOR REVIEW | 63 | 0 | — |
| mathematics | READY FOR REVIEW | 59 | 0 | — |
| **Seven passing, total** | | **463** | **0** | |
| english | BLOCKED | 241 | 1 | ASSET_NOT_APPROVED (pronunciation model audio) |
| chemistry | BLOCKED | 46 | 89 | coverage 68, open items 9, lessons 9, source gaps 2 |
| civic-education | BLOCKED | 30 | 21 | coverage 4, open items 13 |
| commerce | BLOCKED | 29 | 57 | coverage 38, open items 16 |
| data-processing | BLOCKED | 29 | 69 | coverage 42, open items 23 |
| economics | BLOCKED | 46 | 64 | coverage 39, open items 20, source gaps 2 |
| financial-accounting | BLOCKED | 21 | 35 | coverage 18, open items 12, source gaps 2 |
| food-and-nutrition | BLOCKED | 32 | 48 | coverage 35, open items 10, source gaps 2 |
| further-mathematics | BLOCKED | 52 | 82 | assets 24, lessons 25, open items 28 |
| geography | BLOCKED | 48 | 89 | coverage 43, open items 24, lessons 21 |
| government | BLOCKED | 53 | 312 | coverage 165, open items 125, lessons 21 |
| physics | BLOCKED | 67 | 88 | assets 35, lessons 38 |
| technical-drawing | BLOCKED | 28 | 131 | assets 111, coverage 10, lessons 9 |
| yoruba | BLOCKED | 25 | 617 | coverage 413, open items 174, no parsed lessons 3 |

Data: `subject_dryrun_summary.csv`, `blockers_by_subject.csv`. Thirteen packages carry `package_status = PENDING` (each produces a `PENDING_PACKAGE` blocker).

## 5. Coverage, source gaps, duplicates, owner decisions

**Coverage** (`coverage_by_subject_term.csv`, derived from package `coverage` entries): IMPLEMENTED_EQUIVALENT 1,679 · PARTIAL 667 · UNRESOLVED 217 · MARKER 109 · SUPPORTED 65. The compiler blocks only PARTIAL and UNRESOLVED. SUPPORTED means the source supports the topic but no equivalent lesson is recorded as implemented; it does not block. Passing subjects still carry such entries (Agricultural Science 10 SUPPORTED, Literature 3, Biology 1) — a reviewer should decide whether that is acceptable.

**Source gaps** (`source_gaps.csv`): 11 registered sources have no coverage entries (chemistry 2, civic-education 1, commerce 1, data-processing 1, economics 2, financial-accounting 2, food-and-nutrition 2) and the three Yoruba sources parse no lessons.

**Duplicate-source concerns**
- No two archive members share a hash.
- The dry-run records one `PROVEN_DUPLICATE` source disposition (parsed teaching bodies proven identical).
- 21 groups of candidate rows share subject, term and title (`duplicate_title_groups.csv`); none has an identical body, i.e. they look like repeated titles across different weeks or supplements, not duplicate content. Seven of these groups are in passing subjects (e.g. Catering Craft "food commodities" ×4 across Weeks 1–4).

**Owner decisions in the repository.** Dedicated owner-decision documents exist for Agricultural Science (five `OWNER-*.md` files), Bookkeeping (`BK-OWNER-DECISIONS.md`) and a Physics brief. For the other passing subjects the only record is a text string inside the package JSON.

## 6. Approval evidence: recorded vs independently certified

Source: `approval_evidence_by_subject.csv`. Definitions: **recorded** = a string in the repository saying an approval or instruction was given. **Independently certified** = a reviewer other than the author attesting to specific content. **The audit found no independently certified approval for any of the seven passing subjects.** It also cannot verify that any recorded approval was actually given, because the records are text authored in the repository.

| Subject | Lessons approved / total | Verified lessons | Recorded approval basis |
|---|---:|---:|---|
| agricultural-science | 47/47 | 47 | One blanket owner decision (45 lessons) + a Week 9 decision (2); document states it is not a credentialed review and that a veterinary gate stays open |
| biology | 48/48 | 48 | Token `USER-ATTESTED-APPROVAL-2026-11-11`; no supporting document found |
| bookkeeping | 32/32 | 32 | "Owner sign-off provided 2026-11-09" for all 32 lessons |
| catering-craft | 38/38 | 0 | Owner reply "ok. Go on." to a bundled approval request |
| french | 40/40 | 0 | Owner instruction to complete the subject; excludes unsupported source claims and exam-board audio |
| literature | 27/27 | 27 | Owner instruction to bring it up to Mathematics' standard |
| mathematics | 27/27 | 27 | Owner instruction to complete the subject, incl. permission to create resources |
| english (blocked) | 152/152 lessons | 0 | Per-lesson `OWNER-ATTESTATION-2026-11-11:<id>` tokens |

Weaknesses:

1. **Readiness does not test approval quality.** `compiler.ts` treats a lesson as approved when it is IMPLEMENTED, `content_approval = APPROVED`, has any non-empty `approval_reference`, and its provenance is `PERMITTED`. Verification is not required.
2. **Most references are one blanket string reused across a whole subject** (one distinct reference for 27–48 lessons in six of the seven subjects). Several are instructions to do the work rather than a review of the finished lessons.
3. **Verification is uneven.** French and Catering Craft pass the dry-run with no lesson marked VERIFIED. Verified-lesson references are mostly CI run identifiers (technical verification), not content certification.
4. **Agricultural Science veterinary gate not represented.** Lesson `SUP-SS1-AGRICULTURAL-SCIENCE-T3-W06-EMBRYO-LAMB-PRESENTATION` is APPROVED and VERIFIED in the package, and open item `AGRICULTURAL-SCIENCE-T3-W06-EMBRYO-LAMB` has `blocks_delivery = false`. Yet the lesson file (\"independent veterinary sign-off REQUIRED before learner release\"), the owner decision (\"must not be released until a qualified veterinary reviewer signs it off\") and the verification addendum (\"not a veterinary sign-off\") all say the sign-off is still required. No sign-off record was found. This subject passes the dry-run while that documented gate is open. The evidence, all under `docs/ss1/work/microtasks/agricultural-science/` (added in revision 2 of this report):
   - **BLOCKING register entry.** `FACT-AND-CONTENT-REVIEW-REGISTER.md` lists `AGRICULTURAL-SCIENCE-T3-W06-EMBRYO-LAMB` as **BLOCKING**. Its required action is to obtain an independent review or sign-off from a qualified veterinarian or veterinary reproduction lecturer, and to \"keep content_approval PENDING and do not certify delivery until review is recorded\". Its reviewer decision, reviewer/qualification, date and approval-reference fields are blank. The register's release rule says no blocking item may be silently closed or reclassified to make the package pass.
   - **The owner authorization is not veterinary review.** `OWNER-AUTHORIZATION-SS1-MILESTONE-20261111.md` (Decision ID `DEC-AG-SS1-MILESTONE-2026-11-11`) states that the authorization is not evidence that veterinary or animal-health content has been independently reviewed by a qualified veterinary professional, and that a specialist review must not be represented as completed unless it actually occurs. The lesson's `approval_reference` points to `OWNER-DEC-AGRICULTURAL-SCIENCE-CONTENT-20261111.md#DEC-AG-SS1-MILESTONE-2026-11-11`, which carries the same Decision ID; that file says it is not a representation that the owner is a credentialed veterinary reviewer and keeps this lesson's veterinary gate open. Neither document supports reading the package's APPROVED state as veterinary approval.
   - **Package state conflicts with the source documents.** The package records `content_approval = APPROVED` and `verification = VERIFIED`. The lesson file header says \"Lesson approval PENDING\" and its change notes say \"Package/lesson approval PENDING; verification DEFERRED\". `LESSON-APPROVAL-REGISTER.md` records this lesson as content approval `PENDING`, verification `DEFERRED`, with the review decision and reviewer fields blank (the register carries a general 11 November status-update note about owner approval being recorded later). The queue entry for the lesson is `IMPLEMENTED_TESTING_DEFERRED` and its completion condition names \"PENDING approval\". The dry-run clears this lesson only because the compiler accepts any non-empty `approval_reference` and `blocks_delivery = false` removes the open item from the blocker list. This audit did not change the package or any of these records.
5. **English** has per-lesson attestations but zero verified lessons and one unapproved asset.

### Non-blocking open items in the seven passing subjects (added in revision 2)

The compiler turns only open items with `blocks_delivery = true` into `OPEN_ITEM` blockers (`compiler.ts:172`). All seven passing subjects therefore show zero open-item blockers, but they still carry **296 open items, every one with `blocks_delivery = false`**. Full list: `non_blocking_open_items_passing_subjects.csv` (generated from the package JSON; 296 unique rows).

| Subject | Open items | By kind |
|---|---:|---|
| agricultural-science | 100 | VERIFICATION 56, FACT 31, CONTENT 13 |
| biology | 124 | CONTENT 50, OWNER_ACTION 40, FACT 32, VERIFICATION 1, PERMISSION 1 |
| bookkeeping | 28 | CONTENT 17, OWNER_ACTION 6, VERIFICATION 4, FACT 1 |
| mathematics | 19 | CONTENT 9, VERIFICATION 3, VISUAL 2, FACT 2, OWNER_ACTION 1, no kind 2 |
| catering-craft | 11 | OWNER_ACTION 4, FACT 4, CONTENT 2, PERMISSION 1 |
| french | 10 | FACT 3, OWNER_ACTION 4, VERIFICATION 2, CONTENT 1 |
| literature | 4 | OWNER_ACTION 1, CONTENT 1, VERIFICATION 1, no kind 1 |
| **Total** | **296** | |

Open items that name an unresolved human review or safety gate yet do not block (verbatim required actions):

- **Biology, `BIOLOGY-T3-W01-COVERAGE` (CONTENT):** \"Student lesson is present. Practical culture activity remains blocked until a qualified teacher/lab provides an approved safety SOP.\" This is a **safety-SOP** gate; the item itself does not block delivery.
- **Biology, `BIOLOGY-T3-W02-GROWTH-PHASES` (CONTENT):** \"Teacher to review the model and approve student use; no culturing procedure is provided.\" This is a **teacher-review** gate.
- **Literature, `LITERATURE-T1-W01-TEACHER-REVIEW` (VERIFICATION):** \"Teacher review the corrected wording and source-specific historical claims before independent academic sign-off.\" Its detail adds that the exact intended source correction and independent academic sign-off \"remain subject to Literature teacher confirmation\". This is a **teacher-review** gate, and it is consistent with the finding above that no independent certification exists for Literature.
- **Biology, other items.** Further Biology open items also assign review to a teacher or safety lead and do not block, for example `BIOLOGY-T3-W02-MICROBIAL-CONTROL` (a teacher/lab safety lead must approve any practical procedure) and `BIOLOGY-T1-W04-COVERAGE`, `BIOLOGY-T1-W07-COVERAGE` and `BIOLOGY-T3-W02-NITROGEN-CARBON-CYCLES` (teacher to review supplements). They are in the CSV; this audit did not triage them item by item.
- **Agricultural Science:** the veterinary item above (`AGRICULTURAL-SCIENCE-T3-W06-EMBRYO-LAMB`) is one of its 100 non-blocking items.

Limits of this section: the CSV's `review_language_keyword_match` column is a coarse keyword search aid only (it also matches phrases such as \"independently authored\"). It is not a classification, and no count of \"unresolved gates\" is claimed beyond the items named above. This audit did not judge whether any of these items should block, and did not change any package.

## 7. Uniqueness constraint and importer safeguards

Inspected statically; **no production check was run.**

- The importer inserts with `ON CONFLICT ON CONSTRAINT topics_ingestion_dedupe DO NOTHING`.
- `migrateTopicIngestionIdentity.ts` changes that constraint from `UNIQUE (subject_id, class_name, term_label, title, source_file)` to `UNIQUE (school_code, subject_id, class_name, term_label, order_index)`. **Which definition production currently has is unknown.**
- Candidate-row test (`dedupe_key_collisions_old_key.csv`): under the **old** key, 14 groups / 32 rows would collide (Government 3 groups, Catering Craft 2, Technical Drawing 2, Financial Accounting 2, Chemistry, Civic Education, Commerce, Further Mathematics and French 1 each). Under the **new** key, 0 collisions. Three collision groups are in passing subjects (Catering Craft ×2, French ×1).
- Existing safeguards: school-code and `--yes` gating; an SS1 plan file must be written first; `LOCK TABLE`; a pre-insert check that existing rows in the affected buckets match the audited sequence; a post-insert check that every planned row persisted exactly, inside the transaction. Together these should abort rather than overwrite, but I did not exercise them against a database.

## 8. Tests

Command (repository root, empty environment): `node --import tsx --test tests/ss1/*.test.mts` (35 files before this audit).

| Run | Passed | Failed | Skipped | Total |
|---|---:|---:|---:|---:|
| Recorded baseline (unmodified `master`, prior run) | 296 | 17 | 2 | — |
| `master` @ `5e62674`, reproduced in this rebuild | 296 | 17 | 2 | 315 |
| Audit branch, docs-only (before the guard test) | 296 | 17 | 2 | 315 |
| **Audit branch with the guard test** | **302** | **17** | **2** | 321 |

The 17 failing and 2 skipped test names are identical on `master` and on the audit branch (compared by name, not only by count). The audit adds 6 passing guard tests and **introduces no new failures**. I confirmed the guard can fail: editing the report's "rows cleared" line, or adding `--yes` to the script, each made one guard test fail (files then restored). Full raw logs were kept outside the repository; the totals, the names of all 17 failing tests and 2 skipped tests, and the reproduction notes are committed in `test_evidence.txt`. Revision 2 of this report re-ran both commits independently and matched the figures above exactly (base 296/17/2 of 315; branch 302/17/2 of 321; failing and skipped names identical).

Baseline details (the same 17 tests fail on `master` and on the audit branch):

- 6 failures in `tests/ss1/_invariants.test.mts` (identity 9 violations, unique ids 6, references 23, open items 175, "state" 1,272, queues 70). The "state" test requires every lesson to be PENDING/DEFERRED with no approval reference, which conflicts with approvals recorded in the packages in section 6; I did not enumerate the 1,272 violations.
- 11 failures in package tests for commerce (2), data-processing (2), economics (2), financial-accounting (2), **food-and-nutrition (1)** and geography (2) (strict-equality assertions). Revision 1 of this report listed five of these six subjects and omitted food-and-nutrition; the total of 11 was correct. Not diagnosed. Not fixed here, as instructed.

The new guard test is not wired into `package.json` or the CI workflows (both unchanged); it runs with the `tests/ss1/*.test.mts` glob.

## 9. Files in this audit

`README.md`, `REPORT.md`, `check_archive_registry.py`, `run_dryruns.sh`, `archive_check_output.txt`, `archive_member_check.csv`, `subject_dryrun_summary.csv`, `blockers_by_subject.csv`, `approval_evidence_by_subject.csv`, `coverage_by_subject_term.csv`, `source_gaps.csv`, `duplicate_title_groups.csv`, `dedupe_key_collisions_old_key.csv`, `non_blocking_open_items_passing_subjects.csv` (revision 2), `test_evidence.txt` (revision 2), `dryrun/` (stdout and plan hashes), plus `tests/ss1/audit-rebuild-20261129.guard.test.mts`.

## 10. What is needed before any import (not done here)

An explicit owner decision per subject, independent review where documents require it (Agricultural Science veterinary gate first), resolution of English's audio asset, a read-only production check of the live `topics_ingestion_dedupe` definition and existing rows, and separate resolution of the blocked subjects.

## 11. Revision log

**Revision 2 (documentation corrections after independent review).** Documentation only; no importer code, package, approval record, database record or curriculum topic was changed. All figures in sections 1 to 5 and 7 (archive identity, 61/61 reconciliation, 1,210 rows, 1,703 blockers, 21-subject totals, seven passing subjects and 463 rows, English, source gaps, coverage, duplicate and dedupe-key counts) are unchanged; the independent review reproduced them. Changes:

1. Section 8 and PR description: package-test failure list now includes food-and-nutrition (1); the total of 11 is unchanged.
2. Section 8: committed `test_evidence.txt` with branch and base totals and all failing and skipped test names, plus reproduction prerequisites (git work tree; tsx, typescript, jszip, mammoth, pg, zod, dotenv, word-extractor).
3. Section 6, weakness 4: Agricultural Science veterinary warning expanded (BLOCKING register entry; owner-authorization disclaimer; APPROVED/VERIFIED versus PENDING/DEFERRED conflict).
4. Section 6: new subsection on the 296 non-blocking open items, with `non_blocking_open_items_passing_subjects.csv`, naming the Biology safety-SOP and teacher-review items and the Literature teacher-review item.
5. Section 1: READY FOR REVIEW definition clarified.
