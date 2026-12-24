# NERDC topic source material

These generated JSON bundles are tied to the original September/October 2025 NERDC PDF binaries listed in `../NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`. The extraction workflow downloads all 12 allowlisted PDFs, verifies each byte count and SHA-256 against the committed fingerprint register, extracts text with Poppler, and then builds the topic bundles.

## Verified coverage in the current extraction

The successful 12-source extraction contains **12 fingerprint-verified PDFs, 233 expected topic records, 251 extracted/mapped source blocks, 19 continuation blocks and zero unmapped blocks**.

| Source ID | Class | Subject | Topics | Binary SHA-256 |
|---|---|---|---:|---|
| P1_CCA | Primary 1 | Cultural & Creative Arts | 16 | `14401149d1dd2249f1e443d40d771be2bf99dd83ce7536163311cfc2cc0bbe3b` |
| P4_CRS | Primary 4 | Christian Religious Studies | 11 | `e446b1a7c6adae310d520cc4696de4a060a4b9260391ed05e4c3771866e3f3bc` |
| JSS1_PHE | JSS1 | Physical & Health Education | 18 | `ad9529230f2ddedb64c35accfdd3b00f5f9967626ff4f987360b23d4e8dfc18a` |
| JSS1_CRS | JSS1 | CRS | 16 | `6c465aa9d01935c6956ac897fd91066aa112a6e94b9e926e9e6c3a91b2995f2b` |
| JSS1_ENGLISH | JSS1 | English Studies | 17 | `b7d866a706627d80429a88c0c35654a3138605d8b764d3d57e87f073085673b5` |
| JSS1_SOCIAL_CITIZENSHIP | JSS1 | Social and Citizenship Studies | 29 | `f5ec1c33caf64ebc5cac6bd8cc1de00dff5414007dbc734f2127c490ef413aab` |
| JSS2_NIGERIAN_HISTORY | JSS2 | Nigerian History | 7 | `c38882f938eb5bf2e9ffe31b0496f612270f72d5e3e5fa04b9c15b31ca16f048` |
| SS1_BIOLOGY | SS1 | Biology | 20 | `7ad0d6d5391e823d618d929267086845ba8bd2742678750a40daa887276a0dbe` |
| JSS2_ENGLISH | JSS2 | English Studies | 20 | `4f845ccc7fffe91185b14488bdb3c3763dd9cb978ed29d98a085a66732c00037` |
| SS1_ENGLISH | SS1 | English Language | 40 | `8aa3b6cbfbc53bb9953d0a5bcc86f736cae2b929280f89bfe40a96f7dd68d709` |
| SS1_DIGITAL_TECHNOLOGIES | SS1 | Digital Technologies | 17 | `9c7f58956e0f6e32c7b4bd073ea5e536765912538bee525bccaee74212852f36` |
| SS2_VISUAL_ARTS | SS2 | Visual Arts | 22 | `d8ecad74842bde568f9906d262286de15abea3b1826f32763acae30bb16eda66` |

## Mapping safeguards and discrepancies

- Every PDF is checked for HTTP success, PDF signature, exact byte count and exact SHA-256 before extraction.
- The builder requires the registered topic count and extracted learning-outcome block count to reconcile, and every topic title must be located in its corresponding block.
- The 19 continuation blocks are attached only where learning-outcome identity, focal competence and adjacent-page identity match.
- Three genuine TOC/detail-heading discrepancies are retained transparently rather than silently rewritten:
  - JSS2 English, TOC page 18: “Reading and Appreciation of short plays”; detailed page heading: “Reading and Appreciating class-appropriate plays”.
  - SS1 English, TOC page 28: “Noun Phrase”; detailed page heading: “Nouns Phrase”.
  - SS1 English, TOC page 31: “Comprehension: Cyber Security/Online Safety”; extracted detailed heading: “Comprehensio n: Cyber Security/Online Safety”.
- For each discrepancy, the official TOC title remains canonical and the PDF heading is recorded as the detailed source heading. No topic is invented to force a match.

## Complete CI artifact

The complete artifact includes the 12 original PDFs, their extracted text files, the 12 topic JSON bundles, the audit JSON, the fingerprint register, and a SHA-256 manifest. The committed JSON bundles alone do not include the PDF binaries.

These are source-grounding records for existing learning workflows, not owner release approval, a claim that all subjects are approved, or proof that student-facing delivery has been enabled. This workflow does not write to the production database.
