# Primary 2 legacy curriculum intake

**Scope:** Primary 2 legacy curriculum only.  
**Original archive:** `BASIC_TWO-20260507T065903Z-3-001.zip`  
**Archive SHA-256:** `cbb5aacb7b4477d2b2eb126ade0a2639f1ad26a92a935bd4658322a56e848b9f`  
**Recorded archive inventory:** 52 ZIP members; SHA-256 and ZIP integrity previously passed in GitHub Actions run [46352792072](https://github.com/PDS-David/sts-school-app/actions/runs/46352792072).

## Evidence baseline

- The Primary 1–6 source hash register contains 49 Primary 2 source-member records, including repeated copies and two explicitly excluded PHE files.
- The 24 December 2026 read-only live crosswalk contains 261 published Primary 2 topic rows across 11 legacy subjects.
- The crosswalk is a historical production snapshot, not a new import plan or evidence that the archive has been fully re-parsed in this workstream.
- The existing importer `backend/src/db/ingestTopics.ts` is the parser of record. This workstream runs it without `--yes`; no database connection or write is permitted.

## Term coverage visible in the existing crosswalk

| Subject | First Term | Second Term | Third Term |
|---|---:|---:|---:|
| Agricultural Science | — | — | 5 |
| Basic Science | 7 | 9 | 9 |
| Basic Technology | 10 | — | 8 |
| Civic Education | 9 | 9 | 8 |
| Computer Studies | 10 | 10 | 8 |
| Cultural & Creative Arts | 7 | 5 | 9 |
| English Language | 10 | 8 | 10 |
| Home Economics | 10 | 9 | — |
| Mathematics | 10 | 10 | 5 |
| Physical & Health Education | 9 | 10 | 9 |
| Social Studies | 10 | 9 | 19 |
| **Term totals** | **92** | **79** | **90** |

A dash means the crosswalk has no published rows for that subject/term bucket; it is not a claim that the school has formally decided the subject is not offered in that term. The source archive and original documents must be checked before classifying a gap.

The current source-coverage baseline identifies four P2 source cells with no retained authoritative source document:

- Agricultural Science — First Term
- Agricultural Science — Second Term
- Basic Technology — Second Term
- Home Economics — Third Term

These remain unresolved. Recover the original documents or obtain the owner's explicit confirmation that the subject is not offered in that term. Do not fill them with NERDC topics, copied content from another class, or invented weekly material.

The 49-member source register reconciles to 30 canonical live source buckets (261 published topic rows), 17 byte-identical archive-member aliases and two excluded PHE duplicate files.

### Duplicate-source handling

- **Same-class duplicates:** 17 byte-identical archive-member aliases are mapped to one canonical source file each. They must not create additional topic rows.
- **PHE:** the two PRY 2 PHE 3RD TERM.docx copies are excluded because they duplicate the retained Primary 1 PHE Second-Term source. The distinct, correctly named P2 source phe basic two.doc remains the P2 Third-Term source.
- **Mathematics:** the P2 Third-Term file is byte-identical to PRY 1 MATHS 2ND TERM.doc. Current importer resolution excludes the P1 copy and retains the already-published P2 source.
- **Social Studies:** the P2 Third-Term SOS PRIMARY 2 THIRD TERM.docx is byte-identical to the two P6 Third-Term copies. Current importer resolution excludes the P6 copies and retains the P2 source; P2 also has a separate, distinct Third-Term source stream.

The shared PRIMARY1_6_SOURCE_INVENTORY.json still labels the Mathematics and Social Studies cross-class groups OWNER_DECISION_REQUIRED, despite the code-level exclusions above. This P2-only workstream does not rewrite P1/P6 source inventory records. Obtain owner confirmation before changing those shared inventory statuses or declaring the cross-class duplicate decisions fully closed.

The member-level verification completed successfully in the Primary 2 intake workflow. The outer archive SHA-256 is `cbb5aacb7b4477d2b2eb126ade0a2639f1ad26a92a935bd4658322a56e848b9f`; all 52 outer entries reconcile as 49 Word documents plus three nested term archives; all 49 registered Word-document hashes match. The three nested archives passed ZIP integrity checks and contain 32 Word documents (10 + 9 + 13); every one of those 32 documents has an exact SHA-256 match in the outer 49-document register. There are no unique nested documents and no unreviewed nested members.

The P2 parser dry-run completed successfully: **261 topic rows from 30 canonical files**, matching the 261-row live crosswalk. It ignored 17 exact duplicate archive members and excluded the two verified duplicate PHE files. The parser flagged **15 source references shorter than 60 characters**. The MVP treatment is now documented in [P2_MVP_DELIVERY_DECISIONS_20261225.md](./P2_MVP_DELIVERY_DECISIONS_20261225.md): four P6-labelled Social Studies rows are retained for audit but withheld from P2 student delivery; eight generic Revision placeholders and the PHE Practical placeholder are grounded in the other registered topics from the same P2 subject/term; two concise Mathematics shape references remain topic-specific.

The P2-specific live verification script `backend/src/db/primary2/verifyLegacyCurriculum.ts` runs a repeatable, read-only database transaction and compares the current P2 rows with the 261-row crosswalk. It verifies IDs, subject, term, order, titles, source filenames, source-reference presence/length and optional metadata. It reports the four source gaps, all 15 short source references and the two cross-class duplicate groups still marked for owner decision; it cannot write to the database. An independent read-only Render Postgres comparison has also been completed and recorded in `P2_PRODUCTION_READ_ONLY_VERIFICATION_20261225.json`: production database `sts_school_db_2` contains exactly 261 P2 rows, all 261 match the crosswalk, with zero mismatches or extra rows and term totals of 92/79/90. No P2 NERDC packages are currently staged. The repeatable GitHub Actions operation `preflight-primary2-legacy` remains available after merge; neither that workflow operation nor any production write was executed in this work.

**Import decision:** the existing crosswalk already records 261 published P2 legacy topics. Do not re-import these rows or create duplicate topics. The correct next production action is read-only verification. No P2 legacy apply operation is provided while the four source cells remain unresolved; any future additions require source recovery, a reviewed P2-only plan, a fresh verified backup and separate owner approval.

## Separate NERDC reference curriculum

The revised NERDC Primary 2 source-status register now has **11 topic/outcome-verified bundles (165 topics)**: nine existing bundles (125 topics) plus the committed `P2_CCA` bundle (18 topics) and `P2_SOCIAL_CITIZENSHIP` bundle (22 topics). Each bundle has per-topic source material, learning outcomes and page provenance. The two source options without retrieved binaries are Igbo and optional Arabic. The required one-Nigerian-language choice is covered by the verified Yoruba and Hausa bundles. NERDC does not specify school-term allocation. The staging importer now supports all 11 P2 bundles and has an exact `--class "Primary 2"` filter so a read-only staging plan or later approved staging operation can be limited to P2. These records remain separate from the legacy three-term curriculum and may only appear through the read-only student NERDC preview after explicit staging; they must not replace or activate the legacy curriculum. The production workflow now has a read-only `preflight-nerdc-preview-primary2` operation and a separate `stage-nerdc-preview-primary2` operation. Staging requires a recent successful backup, independent local decryption verification, and the exact owner confirmation `STAGE_PRIMARY2_NERDC_PREVIEW_ONLY_NOT_ACTIVE`. Neither operation has been run in this work.

## Acceptance conditions

1. Verify archive SHA-256 and all 52 entries.
2. Run the existing parser against the extracted Primary 2 archive without `--yes`.
3. Reconcile every extracted source file, subject, term, topic count, exact duplicate and exclusion against the hash register and live crosswalk.
4. Review all parser blockers and source anomalies; do not invent missing topics or term assignments.
5. Produce a source-backed P2 reconciliation report and tests.
6. Run the P2-only read-only production verification; do not re-import the 261 existing rows. Any future write requires source-gap resolution, a reviewed P2-only plan, a fresh verified backup and separate owner approval.

**Status:** intake preparation in progress. No production database writes, migrations, curriculum activation or deployment are part of this workstream.


## MVP delivery disposition

The current production P2 legacy curriculum is accepted for MVP student delivery after the narrow P6-label guard is deployed. The live 261-row source crosswalk remains unchanged; the four P6-labelled Social Studies records are hidden from P2 students/parents and blocked from direct lesson/progress routes, leaving 257 student-visible legacy topics. The four absent source cells remain empty and non-blocking; no content is fabricated or borrowed from another class. The P2 Mathematics cross-class duplicate is resolved for this scope by retaining the explicitly P2-named source. The shared six-class inventory continues to preserve raw duplicate evidence. See [P2 MVP delivery decisions](./P2_MVP_DELIVERY_DECISIONS_20261225.md).
