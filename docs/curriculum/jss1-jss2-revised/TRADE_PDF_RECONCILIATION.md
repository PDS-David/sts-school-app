# Trade PDF evidence reconciliation (Task 4, PR #1117)

Status: **evidence review only. Nothing here is approved or ready for students.** Written from existing repository records at head `1f61bfe23`. No crawling, no new downloads, no candidate-list expansion, no PDF bytes handled. Existing discovery snapshots and evidence files are untouched.

## 1. Stage definitions (kept separate)
Candidate found → PDF retrieved → fingerprint verified → class/subject identified → edition established → topics extracted → topics independently reviewed → curriculum approved → ready for student release. A matching hash or an OCR date proves none of the later stages.

## 2. Hash reproduction (existing records only)
- **29 core records: 29/29 consistent in the records.** For each, `PDF_VERIFICATION.csv` `sha256` equals the hash recorded in `JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv` (23) or `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv` (6), and `hash_vs_prior=MATCH` for all 29. The source of that reproduction is a GitHub Actions re-download. I could not re-hash the bytes: no PDF is tracked in the repo (0 `.pdf` files) or present in this environment. So reproduction from files is **UNRESOLVED**; reproduction from recorded CI output is consistent.
- **11 trade records: not independently reproduced.** Their `prior_sha256` is the hash from the earlier discovery run (`LMIS_LISTING_CANDIDATES.csv`), so `MATCH` means two CI downloads agreed with each other. None of the 11 hashes is in `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv` or the candidate source manifest. Bytes, hashes and page counts agree between the two CSVs for all 40 rows.
- **Verification CSV pre-dates the hardened script.** `PDF_VERIFICATION.csv` (commit `ffc801bae`) has the old column set. It lacks `outcome`, `approval_status`, `class_subject_check`, `human_review` etc. that `scripts/verify-lmis-pdfs.py` (commit `1f61bfe23`) now writes. It has not been regenerated; regenerating needs a CI run (a download), which this task forbids. Its `edition_status=EDITION_CONSISTENT` and `stages_reached=...EDITION_TITLE_FROM_DOCUMENT` labels over-state what a month/year clue shows. Read them as clue only.

## 3. The 11 trade candidates
Columns: bytes available / hash recorded / hash reproduces / cover identifies class+subject / edition established / topics extracted / independent review / curriculum approved / student-ready.

| # | Class | Subject as shown | Source path (host lmis.nerdcportals.com.ng) | Bytes available | Hash recorded | Hash reproduces | Cover class+subject | Edition established | Topics extracted | Independent review | Approved | Student-ready |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | JSS 1 | Solar Photovoltaic Installation and Maintenance (trade slot 1) | `/j1_trades/necurrdc/1.pdf` | NO (not in repo/env) | YES `22bd0908c1a9` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 2 | JSS 1 | Fashion Design and Garment Making (trade slot 2) | `/j1_trades/necurrdc/2.pdf` | NO (not in repo/env) | YES `0d75d859aba6` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `none`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 3 | JSS 1 | Livestock Farming (trade slot 3) | `/j1_trades/necurrdc/3.pdf` | NO (not in repo/env) | YES `deccde8c78d3` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 4 | JSS 1 | Beauty and Cosmetology (trade slot 4) | `/j1_trades/necurrdc/4.pdf` | NO (not in repo/env) | YES `66e8b9442099` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 5 | JSS 1 | Computer Hardware and GSM Repairs (trade slot 5) | `/j1_trades/necurrdc/5.pdf` | NO (not in repo/env) | YES `6cebdadf9738` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `none`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 6 | JSS 1 | Horticulture and Crop Production (trade slot 6) | `/j1_trades/necurrdc/6.pdf` | NO (not in repo/env) | YES `5e8b27fa2b33` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `none`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 7 | JSS 2 | Solar Photovoltaic Installation and Maintenance (trade slot 1) | `/j2_trades/necurrdc/1.pdf` | NO (not in repo/env) | YES `ee896a1370b6` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 8 | JSS 2 | Fashion Design and Garment Making (trade slot 2) | `/j2_trades/necurrdc/2.pdf` | NO (not in repo/env) | YES `d7fcfa07cf30` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 9 | JSS 2 | Livestock Farming (trade slot 3) | `/j2_trades/necurrdc/3.pdf` | NO (not in repo/env) | YES `f05720d1aa60` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 10 | JSS 2 | Beauty and Cosmetology (trade slot 4) | `/j2_trades/necurrdc/4.pdf` | NO (not in repo/env) | YES `9776dd56ef2a` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |
| 11 | JSS 2 | Horticulture and Crop Production (trade slot 6) | `/j2_trades/necurrdc/6.pdf` | NO (not in repo/env) | YES `eb6731b3136d` | CI-only, see §2 | YES (cover text) | UNRESOLVED (clue: text layer `SEPTEMBER 2025`, OCR `SEPTEMBER 2025`) | NO | NO | NO | NO |

Notes:
- Cover class and subject: the saved cover text names the class and subject for all 11 (e.g. JSS1 trade 5 "COMPUTER HARDWARE AND GSM REPAIRS FOR JSS 1"). This is a text match; no human reviewer has recorded confirmation.
- JSS2 trade 1 cover reads "SOLAR PHOTOVOLTAIC SYSTEM", JSS2 trade 2 reads "FASHION AND GARMENT MAKING" (the word FORMATTED also appears), differing from the listing labels. Reviewer should confirm these are the same subjects.
- Topics extracted: no trade topic or outcome file exists in `extraction/`. The coverage report still shows all 36 trade rows as `BLOCKED_SOURCE_NOT_RETRIEVED`; that is stale relative to the discovery but is left unedited here.
- Independent review/approval: none found. All candidate rows are `CANDIDATE_ONLY (not reviewer-confirmed)`.
- Source-URL source paths above are relative to the LMIS host named in the header.

## 4. Edition uncertainties (all `UNRESOLVED`)
- **No trade edition is established.** A reviewer has not confirmed any cover.
- JSS1 trades 2 (Fashion), 5 (Computer Hardware/GSM), 6 (Horticulture): text layer empty. OCR of pages 1-3 reads "September 2025", a clue only. Not accepted as the edition.
- JSS1 trades 1, 3, 4 and JSS2 trades 1, 2, 3, 4, 6: text layer and OCR both read September 2025. Still a clue only, pending reviewer cover check.
- PDF creation dates differ from the cover month: JSS1 trades Sep-Oct 2025; JSS2 trades Aug-Nov 2026 (e.g. JSS2 trade 1 Nov 12 2026). Not explained by the records. Whether these are re-exports of the September 2025 edition is **UNRESOLVED**.

## 5. JSS2 listing/link gaps (all `UNRESOLVED`)
The official listing rows exist with `href="#"` and no PDF URL recorded:
- JSS2 Igbo Language (slot 4)
- JSS2 Arabic Language (slot 12)
- JSS2 French (slot 13)
- JSS2 Computer Hardware and GSM Repairs, trade slot 5

Missing: any usable link or authoritative location. Earlier 404s are recorded for the three core subjects. This is not evidence that no official document exists. Needs owner/NERDC confirmation. Not searched further here.

## 6. Topic extraction, review and approval gaps
- Topics/outcomes extracted for the 11 trades: **0**.
- Independent review of any trade topic: **none** (nothing to review).
- Curriculum approval for any trade: **none**. No NERDC approval is claimed.
- Promotion to `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`: **none**.
- Also open: term allocation, printed page numbers, learner trade selection, tested student route (see `OUTSTANDING_BLOCKERS.md`).

## 7. Ready for student use
**Nothing in this report is ready for student use.** The 11 trades are candidates with recorded fingerprints and cover-text identification only. No import, activation or release is authorised by this document.
