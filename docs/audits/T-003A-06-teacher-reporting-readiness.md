# T-003A-06 — Teacher reporting readiness

## Verified starting point

- Remote `master` at task start: `b31177026265d59cd64ac1734acbd1a7c27cbca7`.
- PRs #1141, #1142, #1143 and #1144 were confirmed merged into `master`.
- Dedicated branch: `feat/T-003A-06-teacher-reporting-readiness`, created directly from that SHA.

## Scope boundaries

This task covers the teacher-facing physical-report workflow: approved class/subject roster selection, term/session report viewing, collation of the student's marks and class-level records, mobile report navigation, and regression coverage.

Authentication/login implementation and missing-mark-versus-zero semantics are explicitly excluded. Do not modify authentication files or score-presence/zero interpretation. Teacher report viewing remains view-only; teacher print/export remains prohibited. No production migration, production data change, deployment or APK build is permitted.

## Initial findings

1. Backend report endpoints already authorize each student against active physical report-roster membership and approved `teacher_assignments`. Class teachers receive class-level attendance/remarks; subject-only teachers receive only their approved subject scores and no class-level fields.
2. Mobile navigation still classifies subject teachers using the legacy `user.assigned_class` token field. A teacher with valid approved assignments but a missing/stale legacy claim can therefore be shown the wrong reporting screens.
3. Subject-only teachers can see their assigned students in the roster, but the roster disables row selection and the teacher navigator hides the read-only term/session report screens. This blocks report collation despite backend authorization.
4. The shared student-detail screen also decides teacher controls from a legacy claim. The teacher navigator should therefore use a dedicated report-only view rather than exposing student-detail editing controls.
5. The read-only term report defaults to the current term without a teacher-selectable reporting-period control. The session report accepts an academic-year parameter but does not provide a year selector.
6. Subject remarks are included in the report API and PDF template but were omitted from both mobile report score tables.
7. Score entry still uses the legacy `user.assigned_class` claim to decide whether to load class-scoped subject options. This was deliberately left untouched because `ScoreEntryScreen.tsx` is an expected Short-task-2 editing surface for missing-mark-versus-zero behavior; the two tasks must coordinate before changing that file.
8. The mixed-role report-remarks screen started from the union student roster and did not filter the picker to classes where the teacher had approved class-teacher authority.

## Implementation plan

- Drive teacher reporting navigation from the role and the server-authorized student roster, never the legacy assignment claim.
- Route every teacher roster row to a dedicated read-only teacher report. The report API now returns an explicit `report_scope` (`class_teacher` or `subject_only`) derived from approved assignments. Mobile uses this server-authoritative value—not shared term metadata or a second roster request—to decide whether attendance and class-level remarks are visible. Missing scope fails closed for teachers.
- Make term and academic-year selection available in teacher report views while retaining backend authorization on every request.
- Display subject-teacher remarks alongside each subject score and keep class-level remarks/attendance restricted to class-teacher report contexts.
- Keep the shared student-detail editing screen out of the teacher navigator; teacher report views remain read-only.
- Limit the class-remark picker to approved class-teacher classes.
- Leave `ScoreEntryScreen.tsx` unchanged for Short-task 2; verify its per-class subject selection after that task lands.
- Preserve report print/export denial for teachers and the existing subject/class-level data separation.
- Regression test explicitly covers the subtle case where subject-only report responses contain shared `days_opened` term metadata: mobile must not interpret that metadata as class-teacher authority.
- Add focused mobile navigation regressions and backend report-collation/isolation integration coverage; run backend/mobile typechecks and the relevant CI workflows.
