# Primary 2 MVP delivery decisions

**Decision date:** 25 December 2026  
**Scope:** P2 legacy curriculum already present in production. These decisions make the current source-backed material usable without pretending that missing source documents exist.

## MVP disposition

The existing production legacy curriculum is accepted for MVP student delivery after the P2 delivery guard in `backend/src/utils/primary2MvpDelivery.ts` is deployed.

- The production crosswalk contains 261 exact legacy rows.
- Four P6-labelled rows embedded in the byte-identical P2/P6 Social Studies Third-Term document are retained in the audit database but withheld from P2 student/parent topic lists, lesson generation and progress endpoints.
- Expected P2 student-visible legacy rows after that narrow exclusion: **257**.
- No existing topic rows are deleted or rewritten.
- Four missing subject/term cells remain empty and are non-blocking for MVP. They are not assigned NERDC topics, other-class content or invented lessons. The UI can only offer topics present in the active legacy curriculum.
- No P2 legacy import is needed: the live database already matches the crosswalk.

## Cross-class duplicate decisions

1. **Mathematics:** retain the P2-named Third-Term file for P2. Its byte-identical P1 Second-Term copy remains available to P1. This is a cross-class source reuse, not a reason to remove valid P2 content.
2. **Social Studies:** retain the P2-named Third-Term file for audit and P2 scope. The four entries explicitly labelled Primary 6 (including the Lagos State UBE entry in that same stream) are withheld from P2 student delivery by exact class, subject, term, filename and title matching. The remaining P2-labelled topics stay available.

The shared six-class inventory continues to preserve the raw duplicate evidence and its global review status; this P2-only delivery policy does not rewrite P1/P6 records.

## Fifteen short source references

- Four P6-labelled Social Studies rows are withheld as described above.
- Eight generic `Revision` placeholders are generated using the actual registered topic titles and learner-safe source notes from the same P2 subject and term. The lesson cache key is versioned so an older placeholder-only lesson cannot be reused.
- The PHE `: Practical` placeholder uses the registered P2 PHE topics and their source notes for lesson grounding.
- Two short Mathematics shape references remain available because the titles are specific and the source references contain concise topic-specific material.

This is an MVP handling policy, not a claim that the short source notes have been expanded into full lesson notes. Lessons remain generated from the recorded class, subject, term, topic and registered source material.

## NERDC reference preview

P2 has 11 fingerprint-verified NERDC preview packages containing 165 topics. The student-only reference preview feature is implemented separately from active legacy learning. NERDC topics are not assigned terms and do not replace the active curriculum. Production staging is a separate guarded operation; until that operation is completed, the preview screen correctly reports that no P2 packages are staged.

## Explicitly not done

- No source text was invented.
- No missing subject-term cell was filled with material from another class.
- No production topic row was deleted or rewritten.
- No legacy re-import was run.
- No NERDC package was activated as the teaching curriculum.
- No production NERDC staging was performed without the independent encrypted-backup verification required by the production workflow.

## MVP acceptance

P2 legacy student delivery is accepted for MVP when the exact-live-crosswalk check passes and the four mislabelled P6 rows are withheld by the application. The four source gaps remain visible as coverage limitations, not launch blockers. Full source completeness and production NERDC preview staging remain separate follow-up work.
