# Owner content-review decision — JSS1 CRS: Call to Repentance

- **Reviewer:** School owner (user-confirmed reviewer)
- **Decision:** APPROVE
- **Decision date:** 2026-12-24
- **Reviewed PR:** [#1286](https://github.com/PDS-David/sts-school-app/pull/1286)
- **Reviewed branch:** `integration/jss1-source-heading-audit-20261224`
- **Exact reviewed commit:** `9e30954b43e31ca9a11631ec540ee889765750c2`
- **Exact lesson path:** `docs/curriculum/incoming/jss1/student_packages/christian-religious-studies/13-call-to-repentance.md`
- **Exact reviewed lesson blob:** `471dd876fd8fef1a98dd8128756ec1fece940732`
- **Official source:** NERDC, *New Revised Basic Education Curriculum: Christian Religious Studies, JSS 1*, September 2025, printed page 13; PDF SHA-256 `6c465aa9d01935c6956ac897fd91066aa112a6e94b9e926e9e6c3a91b2995f2b`.

## Reviewer comment

“Please clarify the Matthew 1:1–12 discrepancy against the official curriculum source before release.”

## Required source clarification before release

The official NERDC printed page 13 does in fact print the reference as **“Lk. 3:1–14; Matt. 1:1–12.”** The curriculum source therefore contains that citation; it must not be silently rewritten or misrepresented.

Matthew 1:1–12 is the genealogy/opening lineage of Jesus, not the account of John the Baptist's public call to repentance. Matthew 3:1–12 is the passage describing John the Baptist's ministry and call to repentance. Luke 3:1–14, also cited by NERDC, directly covers John's preaching and practical instructions.

Before release, the lesson and teacher source note must state clearly:
1. NERDC's printed reference is **Matthew 1:1–12** (faithfully transcribed source citation).
2. That reference appears contextually inconsistent with the John the Baptist topic.
3. **Matthew 3:1–12** is supplied as a clearly labelled editorial cross-reference for the John the Baptist account, not falsely attributed to NERDC.
4. Retain Luke 3:1–14 as the other official curriculum reference.
5. Preserve the original NERDC PDF and its fingerprint; do not alter the source file or its source mapping.

The owner's decision is **APPROVE**, with the above clarification recorded as a mandatory release condition. This does not convert the decision into “approve with corrections”; it records the owner's approval and the specific clarification that must be completed before student release.

## Scope and non-approval implications

This decision applies only to the exact lesson blob and commit listed above. It does not approve other CRS lessons, all JSS1 CRS content, a later changed version of this lesson, database activation, production import, or student delivery. A materially changed lesson version must be tied to a new review record or explicitly confirmed by the owner.

Technical validation and authenticated student-access verification remain separate release gates.
