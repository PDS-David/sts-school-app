#!/usr/bin/env python3
import csv, json, os, re, sys, collections, hashlib
OUT = sys.argv[1]
REPO = sys.argv[2]
BR = sys.argv[3]
def rd(n): return list(csv.DictReader(open(os.path.join(OUT, n), newline='', encoding='utf-8')))
inv = rd('topic_inventory.csv'); cov = rd('subject_coverage_report.csv'); src = rd('source_reconciliation.csv')
ready = json.load(open(os.path.join(OUT, 'import-ready/jss3_topics_import_ready.json'), encoding='utf-8'))
ready_csv = list(csv.DictReader(open(os.path.join(OUT, 'import-ready/jss3_topics_import_ready.csv'), newline='', encoding='utf-8')))
old = list(csv.DictReader(open(os.path.join(REPO, 'docs/curriculum/20261129-secondary-audit/JSS3_dryrun_inventory.csv'), newline='', encoding='utf-8')))
imp = [r for r in inv if r['status'] == 'importer_parsed']
SUBJ = sorted({r['subject'] for r in imp})
checks = []
def chk(name, ok, detail=''):
    checks.append((name, bool(ok), detail))
    return ok

chk('14 subjects represented, each with rows in both terms', len(SUBJ) == 14 and all(sum(1 for r in imp if r['subject'] == s and r['destination_term'] == t) > 0 for s in SUBJ for t in ('1st Term', '2nd Term')), ', '.join(SUBJ))
chk('Subject set equals the 14 subjects of the existing JSS 3 audit', set(SUBJ) == {r['subject'] for r in old})
chk('All 39 archive files (38 DOC/DOCX + 1 RTF) readable and present in source_reconciliation', sum(1 for r in src if r['archive'].startswith('JSS3_') and r['readable'] == 'yes') == 39)
chk('38 DOC/DOCX processed by importer (37 yield rows; 3RD TERM CIVIC yields only revision/exam/duplicate entries); RTF handled separately', sum(1 for r in src if r['processed'] == 'yes') == 38 and sum(1 for r in src if r['processed'] == 'yes' and int(r['importer_rows_destination']) > 0) == 37)
chk('All 38 DOC/DOCX hashes match the repository expected-source manifest', sum(1 for r in src if r['repo_hash_status'] == 'MATCH') == 38)
orders_ok = True
for s in SUBJ:
    for t in ('1st Term', '2nd Term'):
        o = sorted(int(r['order_index']) for r in imp if r['subject'] == s and r['destination_term'] == t)
        if o != list(range(1, len(o) + 1)): orders_ok = False
chk('order_index is unique and gap-free (1..n) per subject and term', orders_ok)
keys = [(r['subject_name'], r['term_label'], r['order_index']) for r in ready]
chk('Import-ready (subject, term, order_index) unique, matching schema UNIQUE constraint', len(keys) == len(set(keys)))
chk('Import-ready rows: school_code=secondary, class=JSS 3, term in {1st,2nd}', all(r['school_code'] == 'secondary' and r['class_name'] == 'JSS 3' and r['term_label'] in ('1st Term', '2nd Term') for r in ready))
chk('Import-ready rows all have title, source_file and non-empty source_reference', all(r['title'] and r['source_file'] and r['source_reference'].strip() for r in ready))
chk('Import-ready JSON and CSV agree (305 rows, same keys)', len(ready) == len(ready_csv) == 305 and [(r['subject_name'], r['term_label'], str(r['order_index'])) for r in ready] == [(r['subject_name'], r['term_label'], r['order_index']) for r in ready_csv])
a = sorted((r['subject'], r['destination_term'], int(r['order_index']), r['source_week'], r['topic_title']) for r in imp)
b = sorted((r['subject'], r['term'], int(r['order_index']), r['source_week'], r['topic_title']) for r in old)
chk('305 importer rows identical (subject, term, order, week, title) to merged repo audit JSS3_dryrun_inventory.csv', a == b)
chk('No Third Term destination rows and no Computer Studies', not any(r['destination_term'] == '3rd Term' for r in imp) and not any('computer' in r['subject'].lower() for r in inv))
chk('No row from another class (all JSS 3, source paths under JSS 3/)', all(r['class_name'] == 'JSS 3' and r['source_file'].startswith('JSS 3/') for r in inv))
chk('Unconfirmed Music RTF candidates are not import-ready', all(r['import_ready'] == 'no' for r in inv if r['status'] == 'rtf_candidate_unconfirmed') and not any('Alpha term music' in r['source_file'] for r in ready))
# week order inside a source file (informational)
def wk(label):
    W = {'ONE':1,'TWO':2,'THREE':3,'FOUR':4,'FIVE':5,'SIX':6,'SEVEN':7,'EIGHT':8,'NINE':9,'TEN':10,'ELEVEN':11,'TWELVE':12}
    s = label.upper(); n = [int(x) for x in re.findall(r'\d+', s)]
    for w, v in W.items():
        if re.search(r'\b%s\b' % w, s): n.append(v)
    return min(n) if n else None
back = []
byfile = collections.defaultdict(list)
for r in imp: byfile[r['source_file']].append(r)
for f, rs in byfile.items():
    # same file, in importer order (term then order)
    rs2 = sorted(rs, key=lambda r: (r['destination_term'], int(r['order_index'])))
    last = {}
    prev = None
    for r in rs2:
        w = wk(r['source_week'])
        if w is None: continue
        if prev is not None and w < prev[0] and r['destination_term'] == prev[2]:
            back.append((f.split('/')[-1], r['subject'], r['destination_term'], int(r['order_index']), prev[1], r['source_week']))
        prev = (w, r['source_week'], r['destination_term'])
checks_ok = all(c[1] for c in checks)

# ---- tables
terms = ('1st Term', '2nd Term')
tbl = ['| Subject | 1st Term | 2nd Term | Total | of which from 3rd-Term sources | Instructional | Revision | Examination |', '|---|---:|---:|---:|---:|---:|---:|---:|']
tot = collections.Counter()
for s in SUBJ:
    rs = [r for r in imp if r['subject'] == s]
    c1 = sum(1 for r in rs if r['destination_term'] == '1st Term'); c2 = sum(1 for r in rs if r['destination_term'] == '2nd Term')
    f3 = sum(1 for r in rs if r['source_term'] == '3rd Term')
    m = collections.Counter(r['delivery_mode'] for r in rs)
    tbl.append('| %s | %d | %d | %d | %d | %d | %d | %d |' % (s, c1, c2, len(rs), f3, m['instructional'], m['revision'], m['examination_preparation']))
    for k, v in (('1', c1), ('2', c2), ('t', len(rs)), ('3', f3), ('i', m['instructional']), ('r', m['revision']), ('e', m['examination_preparation'])): tot[k] += v
tbl.append('| **Total** | **%d** | **%d** | **%d** | **%d** | **%d** | **%d** | **%d** |' % tuple(tot[k] for k in '12t3ire'))
TABLE = '\n'.join(tbl)
cnt = collections.Counter(r['status'] for r in inv)
mode_all = collections.Counter(r['delivery_mode'] for r in inv)

gaps = [(c['subject'], c['term'], c['source_weeks_absent_within_range']) for c in cov if c['source_weeks_absent_within_range']]
GAPS = '\n'.join('- %s, %s: week(s) %s' % g for g in gaps)
pd = []
by_subj = collections.defaultdict(list)
for r in imp: by_subj[r['subject']].append(r)
for r in imp:
    if 'Possible duplicate' in r['notes']: pd.append(r)
PD = '\n'.join('- %s / %s #%s `%s` (%s)' % (r['subject'], r['destination_term'], r['order_index'], r['topic_title'][:70], r['source_file'].split('/')[-1]) for r in pd)
held = [r for r in inv if r['status'] == 'held_owner_decision']
HELD = '\n'.join('- %s | %s | %s | week %s | %s' % (r['subject'], r['source_term'], r['source_file'].split('/')[-1], r['source_week'], r['topic_title']) for r in held)
CHK = '\n'.join('| %s | %s | %s |' % (n, 'PASS' if ok else '**FAIL**', d.replace('|', '/')) for n, ok, d in checks)
BACK = '\n'.join('- %s (%s %s #%s): week "%s" follows "%s"' % (b[0], b[1], b[2], b[3], b[5], b[4]) for b in back) or '- none'

n_music_cand = cnt['rtf_candidate_unconfirmed']
report = f"""# JSS 3 validation report

Branch `{BR}` — import-preparation contribution only. No database was contacted and no importer code, migration or existing curriculum record was changed.

## 1. Class and archive identification (automatic)
- Class: **JSS 3** only. Three archives (`JSS3 1ST TERM`, `JSS3 2ND TERM`, `JSS3 3RD TERM`; 14 + 14 + 11 = 39 files) plus one standalone RTF.
- Formats: 35 DOCX, 3 DOC, 1 RTF (inside the 1ST TERM archive) and a byte-identical standalone copy of that RTF. No XLS/XLSX/CSV/PDF/TXT present. No file was unreadable. Per-file results: `source_reconciliation.csv`.
- Tools: the repository's own importer in **dry-run mode** (`cd backend && node --import tsx src/db/ingestTopics.ts --root <root> --school-code secondary`, no `--yes`, no database), `pandoc`/LibreOffice for an independent text pass, LibreOffice for the RTF scratch conversion.
- JSS 3 normal instruction + examination preparation applies (SS 3-only rule not relevant).

## 2. Counts (importer-parsed rows = import-ready rows)
{TABLE}

Third Term: the repository importer deliberately **redistributes** the Third Term sources into 1st/2nd Term (existing owner convention, `jss3ThirdTermRedistribution.ts`); there is no Third Term destination. The original term of every record is preserved in `source_term`. 50 Third-Term topics are in the 305 rows; the remaining Third-Term entries are listed in `topic_inventory.csv` as excluded/held (below).

Inventory records: {len(inv)} = {cnt['importer_parsed']} importer rows + {cnt['excluded_revision_marker']} revision markers + {cnt['excluded_examination_marker']} examination markers + {cnt['excluded_exact_duplicate']} exact duplicates + {cnt['held_owner_decision']} held for owner decision + {cnt['rtf_candidate_unconfirmed']} unconfirmed RTF candidates.

## 3. Automated checks
| Check | Result | Detail |
|---|---|---|
{CHK}

All checks passed: **{'yes' if checks_ok else 'NO'}**.

## 4. Sequence and ordering
- `order_index` is contiguous per subject and term; it is the importer's own order (original-term rows in document order, Third-Term rows placed by the importer's strand rules).
- Week labels that go backwards within one source file and destination term (informational; usually multi-part English/PHE documents or Third-Term rows placed by strand):
{BACK}

## 5. Missing weeks and terms
Weeks not present in any extracted record for that source term, inside the observed week range (this is a source gap or a combined/unnumbered week; it is **not** invented):
{GAPS}

Notable: Mathematics 1st Term week 7 is absent from the source (already known to the repository audit). Home Economics 1st Term is named `WK7-10` and holds weeks 1, 2, 4, 7–10 only. Third-Term scheme-only lines carry no week numbers in the importer map, so Third-Term week gaps cannot be computed.
All three term archives are present. No Computer Studies source exists in this upload (the importer excludes it from JSS 3). Music Third Term has only scheme lines for weeks 7–13 (no lesson text).

## 6. Duplicates and conflicting versions
- Exact duplicate files within the archives: **none** (all 39 SHA-256 values are distinct).
- Standalone `JSS3_Alpha_term_music_Enote.rtf` is **byte-identical** to the RTF in the 1ST TERM archive (SHA-256 `23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8`).
- Exact-duplicate lesson bodies: **6** Third-Term Civic Education rows (weeks 2–7) are identical to First-Term Civic rows; the importer excludes them (listed in the inventory as `excluded_exact_duplicate`). No exact-body duplicates remain among the 305 rows.
- Possible duplicates (same or very similar title within a subject, different bodies — kept, not merged; teacher review):
{PD}
- Conflicting versions: all 38 DOC/DOCX files match the SHA-256 recorded in `docs/jss3/batch2-close/F_INTEGRATION/EXPECTED_SOURCES.csv`, including `JSS 3 MATHEMATICS.docx` (the repo-audited nested-ZIP version `861fa300…`). The later 2023 loose-folder Mathematics copy discussed in `JSS3_RECONCILIATION.md` is **not** in this upload. No conflicting version arrived.

## 7. Examination-preparation classification
JSS 3 includes examination preparation, so revision/examination weeks are kept distinct from teaching content. Classification is by title keyword (`revision`/`review`/`recapitulation` → revision; `exam`/`past question`/`JSCE` → examination_preparation) and by the importer's Third-Term classification. Importer rows: {tot['i']} instructional, {tot['r']} revision, {tot['e']} examination_preparation. Excluded Third-Term markers: {cnt['excluded_revision_marker']} revision, {cnt['excluded_examination_marker']} examination (scheme-only lines or very short markers with no lesson text).
**No standalone JSS 3 examination-preparation curriculum (JSCE/BECE past-question bank or a dedicated exam syllabus) is in the archives.** Only scheme revision/exam weeks exist. This is a content gap against the "examination preparation" requirement and needs an owner decision. Titles flagged `revision` that carry substantial body text (for example CCA "REVIEW OF CHORD AND TRIADS", ~6.8k characters) are teaching-like; the keyword heuristic is a proposal for owner/teacher confirmation.

## 8. Unresolved / not claimed complete
**This package is NOT claimed complete.**
1. Music 1st Term, Alpha-term source: the importer rejects RTF. A scratch LibreOffice DOCX conversion of the RTF yields **{n_music_cand}** candidate weekly topics (weeks 1–8: Revision exercise; Construction of scales A♭/D♭/G♭; Minor, augmented and diminished intervals; Simple and compound time; Terms and signs; Life and works of Schubert and Sam Akpabot; Melody writing; Musical forms). They are in `topic_inventory.*` as `rtf_candidate_unconfirmed` and in `import-ready/unconfirmed/`, **not** in the import-ready 305. The converted DOCX the repository expects (`JSS3 Alpha term music Enote.docx`, sha256 `2556cd70…`) was not supplied; the scratch conversion hash differs (`5fbee00e…`), so provenance is unverified.
2. {cnt['held_owner_decision']} entries held for owner decision (importer manifest holds and two held Third-Term rows):
{HELD}
3. Week gaps listed in section 5 (Mathematics wk 7 etc.), and Third-Term scheme-only lines (revision/examination) with no lesson text.
4. No JSS 3 examination-preparation content beyond scheme revision/exam weeks (section 7).
5. 13 rows have very short source text (<60 chars; importer warning) — scheme-style rows, not full lessons.
6. Content correctness, subject-expert approval and the teaching-sequence decisions for redistributed Third-Term topics are **not** verified here.

## 9. Existing project validation and tests
Environment: Node 22.23.5, dependencies installed from the npm registry (`xlsx` is hosted on `cdn.sheetjs.com`, blocked by the sandbox proxy, so `npm ci` could not run; only importer dependencies were installed in a scratch directory and symlinked; no lockfile or `package.json` change).
- Importer dry-run on the three archives: parsed **305** rows from 37 files; subjects 14; **exit 1: audit BLOCKED by 1 unsupported file (RTF)** — identical outcome to the repository's own 2026-11-29 audit.
- `tests/jss3-topic-inventory.test.mts` (existing, reads committed audit CSVs): **8/8 pass**.
- `tests/jss3-first-term` (14/19 pass), `jss3-second-term` (26/35 pass, 1 skipped), `jss3-third-term` (19/28 pass), run with `JSS3_*_ROOT` pointing at the extracted terms. All failures are `real sources:` tests or one static assertion. The `real sources:` tests fail here because of this upload: they run the importer on a single term root and expect exit 0, 313-row baselines and the converted Music DOCX, so the RTF block and the pinned older counts fail them. One static assertion (`jss3-third-term` #19, a regex over `ingestTopics.ts` source) fails against unchanged repository code; it is independent of this PR, which changes no code.
- `tests/jss3-pending-entries-1f-r3` and `jss3-phe-marker-1f-r5`: could not run in this sandbox (`SyntaxError`/ES module resolution in the partial dependency install). Not claimed as passed.
- This PR's own automated checks (section 3) were run by `tools/build_incoming_package.py` + `tools/make_reports.py`.
- Import-ready records were compared field-for-field to the importer's in-memory `Row` objects (dumped from the unmodified importer through a temporary scratch copy that was deleted) and to the committed repository audit inventory.

## 10. Safety statement
No production or staging database was accessed; no credentials other than a GitHub token for this branch push were used; no migrations, seeds, imports (`--yes`) or deployments were run; no existing curriculum record or other agent's directory was modified.
"""
open(os.path.join(OUT, 'validation_report.md'), 'w', encoding='utf-8').write(report)

handover = f"""# HANDOVER — JSS 3 curriculum import preparation

Status: **import-preparation contribution only.** Not merged, not imported, not certified. Branch `{BR}`.

## What this contains
| File | Purpose |
|---|---|
| `topic_inventory.csv` / `.json` | {len(inv)} traceable records (305 import-ready, 40 held/excluded/unconfirmed) with class, subject, source term, destination term, order, week, title, delivery mode, status, source file/location, body hash |
| `subject_coverage_report.csv` | Per subject and term counts, modes, week gaps |
| `source_reconciliation.csv` | Every source file: archive/member, SHA-256, format, processing result, repository hash match, duplicates |
| `validation_report.md` | Checks, gaps, duplicates, tests |
| `import-ready/jss3_topics_import_ready.csv` / `.json` | 305 rows in the `topics` curriculum-ingestion shape (`school_code, class_name, subject_name, term_label, order_index, week_label, title, source_file, source_reference`) plus `source_term`, `delivery_mode`, `inventory_record_id` |
| `import-ready/unconfirmed/music_alpha_rtf_candidates.json` | 8 Music rows from the RTF — **do not import** until approved |
| `tools/` | Scripts used to build and check this package |
| `manifest.sha256` | SHA-256 of every file in this directory |

## How the data was produced
The existing STS School importer (`backend/src/db/ingestTopics.ts`) was run in dry-run mode on the three term archives so conventions are the project's own, including the owner-approved Third-Term redistribution, held entries and subject names. The importer reads source documents directly (there is no separate import-file format), so the `import-ready/` files are a reviewed snapshot of its rows: use them to reconcile, not as a replacement for the audited importer path.

Re-run: place the archives under `JSS 3/JSS3 1ST TERM`, `…2ND TERM`, `…3RD TERM` and run `cd backend && node --import tsx src/db/ingestTopics.ts --root <parent> --school-code secondary` (no `--yes`).

## Headline numbers
- Class: JSS 3. Subjects: 14. Import-ready topics: **305** (1st Term {tot['1']}, 2nd Term {tot['2']}).
- Delivery mode of the 305: {tot['i']} instructional, {tot['r']} revision, {tot['e']} examination preparation.
- Relationship to the repository: identical to the merged 2026-11-29 audit (`docs/curriculum/20261129-secondary-audit/`), so this contributes **no new topics**; it independently confirms them, adds the provenance/reconciliation layer and surfaces the 8 Music RTF candidates.

## Decisions needed (owner / subject experts)
1. Music Alpha term: supply or approve the converted DOCX (or approve the RTF route) and decide placement against the 3 Third-Term Music rows already in 1st Term. 8 candidate rows are waiting.
2. The {cnt['held_owner_decision']} held entries (see `validation_report.md` §8).
3. Whether a JSS 3 examination-preparation (JSCE/BECE) curriculum should be supplied; none exists in the archives.
4. Confirm the revision/examination classification and the Third-Term redistribution for the owner's reconciliation.
5. Teacher review of possible duplicate titles and of Mathematics week 7 / Home Economics weeks 3, 5, 6 (1st Term) gaps.

## Not done (by design)
No database access, migration, seed, import, deployment or merge. The PR must be reviewed and merged by the project owner.
"""
open(os.path.join(OUT, 'HANDOVER.md'), 'w', encoding='utf-8').write(handover)
open(os.path.join(IMP_README := os.path.join(OUT, 'import-ready/README.md')), 'w', encoding='utf-8').write(
"""# import-ready — JSS 3

- `jss3_topics_import_ready.csv|json`: 305 rows (14 subjects; 1st/2nd Term) produced by the unmodified repository importer in dry-run mode. Columns map to `topics` (`term_label`, `order_index`, `source_file`, `source_reference`) plus `week_label` and `title`. `school_code=secondary`, `class_name=JSS 3`.
- `unconfirmed/music_alpha_rtf_candidates.json`: 8 candidate Music rows parsed from a scratch conversion of the RTF. UNCONFIRMED, not importable.
- Nothing here has been imported. The importer remains the only supported write path and requires project-owner approval.
""")
print('checks_ok', checks_ok)
for n, ok, d in checks: print('PASS' if ok else 'FAIL', n)
print('back', len(back))
