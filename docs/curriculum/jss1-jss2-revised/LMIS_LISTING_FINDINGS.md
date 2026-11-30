# LMIS listing findings (2026-11-30) — source discovery stage only

Stage reached: **source discovery + hash recorded + cover text checked**. Not reviewer-confirmed. No topics extracted or approved from these. No lesson or student access implied.

## Official listing pages (parsed by `scripts/lmis-listing-to-candidates.py`)
- https://lmis.nerdcportals.com.ng/jss_1 , /jss_2 , /j1_trades , /j2_trades
- Each row links `/viewer/<set>/<n>`; the viewer iframe gives the PDF at `<set>/necurrdc/<n>.pdf` (trades: `/j1_trades/necurrdc/<n>.pdf`, `/j2_trades/necurrdc/<n>.pdf`).
- Slot-to-subject map now comes from the official listing labels, not numbering analogy.

## Results (`discovery/listing-candidates/LMIS_LISTING_CANDIDATES.csv`)
1. 29 previously recorded core-subject candidates: URL and SHA-256 all reproduce (29/29).
2. 11 new trade PDFs found: JSS1 trades 1-6, JSS2 trades 1,2,3,4,6. Cover text names the correct class and subject for all 11.
3. Edition on cover not found in first 4 pages of text for JSS1 trades 2 (Fashion), 5 (Computer Hardware/GSM), 6 (Horticulture). Needs OCR or reviewer check. Do not assume.
4. Official listing has **no link** (`href="#"`) for: JSS2 Igbo (4), JSS2 Arabic (12), JSS2 French (13), JSS2 Computer Hardware and GSM Repairs trade (5). Consistent with earlier 404s. Evidence of non-publication on the listing, not proof NERDC has no document. Owner/NERDC confirmation still needed.
5. Rows "Trades" (JSS1 17, JSS2 17) are links to the trade listing pages, not documents.

## Not done
- Reviewer sign-off; promotion into `NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`.
- Topic and outcome extraction for the 11 trades and the 23 earlier candidates.
- Term allocation, printed page numbers, legacy reconciliation, learner subject selection, student route.
- `LMIS_CRAWL`-style probes of `/necurrdc/17..45.pdf` are superseded: trades are not at those paths.
