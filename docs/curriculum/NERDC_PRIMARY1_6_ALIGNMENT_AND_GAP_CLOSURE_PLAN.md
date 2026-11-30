# NERDC Primary 1–6 Curriculum Alignment and Gap-Closure Plan

**Decision date:** 2026-11-30  
**Scope:** Primary 1–6, all three terms, first student release  
**Status:** Authoritative framework identified; detailed grade/subject curriculum extraction and mapping are in progress.  
**Branch:** `curriculum/nerdc-primary-alignment-20261130`

## Owner decision

The first Primary student release will be aligned to the **latest applicable NERDC-approved Basic Education Curriculum**, not to the older 11-subject school archive list as if that list were the current national standard.

This supersedes the 30 November 2026 decision that treated all 11 legacy school subjects as compulsory, separate subjects in every Primary class. That earlier decision remains evidence of the school's historical offering, but it must not override the newer NERDC subject structure.

The release must have **no missing required NERDC class/subject/term coverage** across Primary 1–6. School-specific legacy subjects may be retained as supplementary/enrichment offerings where the school chooses, but they must be labelled as supplementary or mapped to the correct integrated NERDC learning area. They must not be represented as separate compulsory NERDC subjects where the revised framework does not list them.

## Official NERDC / Federal Ministry evidence

1. NERDC's 8 September 2025 special notice identifies the authentic approved subject offerings for the newly revised Basic Education Curriculum and warns against unauthentic subject lists:
   - https://nerdc.gov.ng/content_manager/Press%20Release%20On%20New%20FG%20Curriculum.pdf
2. The same approved offerings are reproduced in the Federal Ministry of Education's 2026 National Operational Guidelines, pages 49–51:
   - https://education.gov.ng/wp-content/uploads/2026/11/FME-APPROVED-GUIDELINES.pdf
3. NERDC's official New Revised Basic Education Curriculum landing page links separate curriculum packages for Primary 1, 2, 3, 4, 5 and 6:
   - https://nerdc.gov.ng/content_manager/new_curriculum_home.html
4. NERDC's older Basic Education Curriculum pages are retained as reference material, but must not be mistaken for the newly revised 2025 subject-offering list:
   - https://nerdc.gov.ng/content_manager/pri1-3.html
   - https://nerdc.gov.ng/content_manager/pri4-6.html
5. NERDC's September 2025 notice states that implementation commences at the beginning of each three-year education cycle (Primary 1, Primary 4, JSS1 and SS1) as the revised curricula are unveiled. The school/app must record the applicable rollout cohort and academic year when mapping the grade-level materials; do not silently assume that a legacy document is the revised curriculum.

## Approved subject offerings

### Primary 1–3

NERDC lists a minimum of 9 and maximum of 10 subjects:

1. English Studies
2. Mathematics
3. Nigerian Languages (one Nigerian Language)
4. Basic Science
5. Physical & Health Education
6. CRS (Christian pupils only) / Islamic Studies (Muslim pupils only)
7. Nigerian History
8. Social and Citizenship Studies
9. Cultural & Creative Arts (CCA)
10. Arabic Language (optional)

### Primary 4–6

NERDC lists a minimum of 11 and maximum of 13 subjects:

1. English Studies
2. Mathematics
3. Nigerian Languages (one Nigerian Language)
4. Basic Science and Technology
5. Physical & Health Education
6. Basic Digital Literacy
7. CRS (Christian pupils only) / Islamic Studies (Muslim pupils only)
8. Nigerian History
9. Social and Citizenship Studies
10. Cultural & Creative Arts (CCA)
11. Pre-vocational Studies
12. French (optional)
13. Arabic Language (optional)

Optional subjects must be represented as optional and only enabled where the school offers them. CRS and Islamic Studies are alternative religious studies pathways for the relevant pupils, not a requirement for every pupil to take both.

## Required legacy-to-current reconciliation

The old archive inventory uses separate labels including Agricultural Science, Basic Technology, Basic Science, Civic Education, Computer Studies, Home Economics and Social Studies. The revised subject structure consolidates or renames some learning areas.

The mapping must be made from the actual NERDC curriculum content, not from name similarity alone:

| Legacy school subject | Revised NERDC destination to investigate | Rule |
|---|---|---|
| Agricultural Science | Pre-vocational Studies (P4–6), or other explicitly stated NERDC theme | Do not assume a separate compulsory subject in P1–3 |
| Basic Technology | Basic Science and Technology (P4–6) where specified | Do not create a separate P1–3 Basic Technology subject |
| Basic Science | Basic Science (P1–3); Basic Science and Technology (P4–6) | Preserve the grade-specific structure |
| Civic Education | Social and Citizenship Studies | Map only content supported by the revised curriculum |
| Social Studies | Social and Citizenship Studies | Map only content supported by the revised curriculum |
| Home Economics | Pre-vocational Studies (P4–6) where specified | Do not assume a separate compulsory subject in P1–3 |
| Computer Studies / ICT | Basic Digital Literacy (P4–6) where specified | Do not assume a separate P1–3 subject without official curriculum evidence |
| English, Mathematics, Nigerian Language, PHE, CCA | Corresponding revised subjects | Confirm exact class-level scope and progression |

This table is a reconciliation worklist, not approval to import any legacy topic. Exact topic placement, term distribution and learning outcomes must be verified against the applicable NERDC grade-level curriculum.

## Gap-closure rules

1. Build a fresh Primary 1–6 matrix from the approved revised NERDC subject offerings. Do not use the old 11-subject × 6-class matrix as the national compliance denominator.
2. For each class, list every applicable required subject, each NERDC theme/topic/content detail and the learning outcome or performance objective where supplied.
3. Map content into the school's three-term delivery structure only after verifying the source's sequence and any official term guidance. Do not invent a term attribution where NERDC provides no term division; document the school's approved pacing decision separately.
4. Every topic must carry provenance: NERDC source title, grade, subject, edition/revision date if stated, source URL or archived file path, page/section, extraction hash, and any school adaptation.
5. Preserve original school archives unchanged. Their missing files remain historical archive gaps, even when the academic requirement is now satisfied from NERDC.
6. Do not use another class's topic as a substitute merely to fill a cell. Vertical progression must be explicit and age-appropriate.
7. Do not invent content. Where a NERDC source cannot be retrieved or a mapping is ambiguous, mark the item blocked and obtain the official source or an owner-approved resolution.
8. Assess every subject for lesson generation, assessment generation, student visibility, progression, save/reload behaviour and class/term routing.
9. Do not import to production, run migrations, merge this PR, or deploy based solely on this plan. Those actions require their own verification and approval.

## Access and extraction blocker

The NERDC landing page currently links the six new grade-level packages through the NERDC LMIS portal:
https://nerdc.gov.ng/content_manager/new_curriculum_home.html

At the time of this audit, automated retrieval of those LMIS package links returned HTTP 403. The official landing page and approved subject list are accessible, but the detailed grade-level curriculum package contents have not yet been extracted and hash-verified in this repository.

Therefore this plan establishes the authoritative framework; it does **not** claim that the detailed Primary 1–6 curriculum topics have already been ingested or that any class is release-ready.

## Acceptance criteria — no missing Primary gaps

A Primary class can only be marked complete when:

- all required NERDC subjects for that grade are present;
- all available NERDC topics/themes/content details and learning outcomes have been accounted for;
- the three-term school pacing map has no unexplained holes or duplicated/misplaced topics;
- legacy school material is mapped, supplementary, or explicitly retired with a documented reason;
- source provenance and review status are complete;
- student lessons and assessments generate correctly;
- students can open, complete, save, resume and progress through the content; and
- automated tests and a representative end-to-end student test pass.

**Release rule:** no Primary class is declared complete merely because a subject row or topic count exists. No Primary class may be omitted from the first student release.
