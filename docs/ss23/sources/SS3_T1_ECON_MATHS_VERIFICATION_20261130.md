# SS3 First Term Economics and Mathematics: source verification (2026-11-30)

Scope: the two received files stored by PR #1113. No production writes, no import, no lesson creation. SS3 remains examination-preparation only.

## 1. Identity and hashes

| Subject | Path (under `received-20261113/ss3/term1/`) | SHA-256 | Bytes |
|---|---|---|---:|
| Economics | `1ST_TERM_S3_ECONOMICS.docx` | `f570f1ad257dc4018c8bec787d1b30ce90312ed01c80cc953ce26b71de10d03c` | 767,596 |
| Mathematics | `MATHS.docx` | `5dfe73c71d665b8aab42464972b7996611cc7dabbeb36b164648be8fb7cd7d45` | 1,209,620 |

Recomputed from the stored bytes; both match `RECEIPT_DIFFS_20261113.csv`. Machine-readable record: `RECEIVED_SS3_T1_PROVENANCE_20261130.csv`.

## 2. Official NERDC URLs: not established

The task asked for the exact NERDC pages and download links these files came from. The evidence does not support that premise, so no URL is recorded.

- The repository's own records (`RECEIPT_20261113.md`, `SOURCE_ARCHIVE_RECOVERY_20261117.md`) state the files came from owner-supplied archives (`SSS 3-20260507T072839Z-3-001.zip`, SHA-256 `045e261aba9475b32b4cb963a2495faf3ddd503860b205aa1e89f0ac07d3c741`). No record names a NERDC page or link.
- Neither DOCX contains an external hyperlink.
- Both are school lesson notes, not NERDC publications. Economics is headed "FIRST TERM E-LEARNING N[OTE]" with a first-page footer "1ST TERM/ECONOMICS/SS3", cites commercial textbooks, and has creator metadata `OLABISI OREYOMI` (created 2018-05-14). Mathematics has creator `MOYO` (created 2017-08-18) and a body week dated "26th-30th September, 2016".
- A web search found NERDC's publications list and curriculum-offering PDFs, but nothing matching these two files. This is not proof they are absent from the site, only that no match was found and none can be asserted.
- The bash sandbox cannot reach nerdc.gov.ng (not on the network allowlist), so I could not crawl the site. Fetching via the web tool was rate-limited at the start of this session and was not retried against NERDC pages.

If NERDC is the intended authority, the owner needs to supply the page or URL. Until then `official_nerdc_url` stays `NOT_ESTABLISHED`.

## 3. Internal inspection

Extraction used python-docx (paragraphs and tables) plus a LibreOffice 24.2 PDF render for page references. Page numbers are approximate to that render (Letter size) and are not stable across versions.

### Economics (22 rendered pages)
- Header: "Economics", "FIRST TERM E-LEARNING N", "CLASS: SS 3". The word NOTE is cut off in both the extracted text and the render. Subject, class and term are still corroborated by the footer.
- Scheme of work: 10 items. Reference books: 4.
- Body: Weeks Three to Ten are present. Weeks Six and Seven are one combined section.
- **Week One (Asian Tigers): no heading, no body.**
- **Week Two (Human Capital): heading followed by one stray fragment ("sons for continued existence of OPEC.") and one petroleum question; no explanatory text.** Only the weekend assignment about human capital survives.
- Tables: one empty table at the top. No images or embedded objects.

### Mathematics (57 rendered pages)
- Heading "SCHEME OF WORK FOR SS3 MATHEMATICS / FIRST TERM", 13 scheme lines (including Mid-term Test, Revision, Examination, Vacation).
- Body present for: indices, indicial equations, logarithms, surds (labelled "WEEK TWO (2)" with a 2016 date), matrices and determinants, quadratic equations, and the start of mensuration.
- **Absent: surds in relation to trigonometry, longitude and latitude (both scheme lines), arithmetic of finance, and any linear-equation lesson.**
- **Week 6 mensuration is truncated**: it ends on an example with no solution, and hemisphere text is missing although the summary table lists hemisphere formulas.
- Week labels are inconsistent (ONE, 2, THREE, TWO (2), 4, 5, 6); a "WEEK 4" heading carries an empty date placeholder.
- One table (shape/area/surface-area/volume formulas), 2 inline shapes, one OLE object, several images. Equations are partly stored as objects, so text extraction does not prove they are preserved. Page-level visual review remains a separate gate.

Full per-topic status: `SS3_T1_ECON_MATHS_TOPIC_COMPARISON_20261130.csv`.

## 4. Old-versus-received comparison: not possible

The older registered bytes (Economics `ab8b06a3d112…`, 1,053,005 bytes; Mathematics `7c68878f7df2…`, 338,020 bytes) were not recovered:

- No git object on any of the roughly 1,020 remote branches fetched has either size, and a search of all objects found only the two received files.
- The 2026-11-17 recovery report already states these bytes were absent from the recovered archives and the Library ZIP inventory.
- I did not have the ChatGPT Library or any other retained archive in this session.

So no content-level topic difference report can honestly be produced. The only older evidence is the first ~100 characters of each file in `HEADER_VERIFICATION.csv`:

- Mathematics: old and received both open "SCHEME OF WORK FOR SS3 MATHEMATICS FIRST TERM 1. Revision: Indices and Logarithm 2. Surds". No difference visible in that window.
- Economics: the old snippet reads "FIRST TERM E-LEARNING NOTE SUBJECT: ECONOMICS CLASS: SS 3 SCHEME OF WORK 1. Economic Less…"; the received header is truncated ("E-LEARNING N") and has no "SUBJECT:" label. This is a visible header difference, but it is a 100-character window and says nothing about the rest of the body.

The size changes point the opposite ways (Economics received is 27% smaller; Mathematics received is about 3.6 times larger), which is consistent with different content or embedded media, but size is not evidence of which is more complete.

Recorded in the CSV as `NOT_COMPARABLE_OLD_BYTES_UNAVAILABLE` for every topic.

## 5. Version recommendation

Both stay `PENDING_OWNER_VERSION_DECISION`. The evidence cannot support a choice:

- Received Economics is missing Week One and Week Two bodies, and its header is damaged; whether the older file has them is unknown.
- Received Mathematics is the larger file but lacks about half of its own scheme, and ends mid-example.
- No NERDC provenance exists to rank either version.

What would settle it: recover the older bytes and rerun the comparison, or the owner states which version is authoritative.

## 6. Boundaries
- No existing register row, `sourceRegistry.json`, or `RECEIPT_DIFFS_20261113.csv` status was changed. The received IDs (`SS23-SRC-f570f1ad257d`, `SS23-SRC-5dfe73c71d66`) are deliberately not added to the registry.
- Nothing here approves, imports or maps content to students. These files are evidence of earlier teaching, not SS3 lessons.
