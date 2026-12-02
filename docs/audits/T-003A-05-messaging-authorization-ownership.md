# T-003A-05 — Messaging authorization ownership and findings

Base: `6bee648a91482dc75700e0d1971562cd20785fc8` (master, after T-003A-04 merge).

## Route and utility ownership

| Surface | Current owner | T-003A-05 responsibility |
|---|---|---|
| Recipient discovery | `backend/src/routes/messages.ts` GET `/contacts`; `backend/src/utils/scope.ts` `getMessageableUsers()` | Replace teacher legacy-claim scope with approved assignment grants; retain non-teacher relationship rules. |
| Message creation and push delivery | `backend/src/routes/messages.ts` POST `/` | Validate recipient authorization against authoritative current relationships before insert and push. |
| Conversation read/read receipts | `backend/src/routes/messages.ts` GET `/conversation/:other` | Check whether historical conversation IDs can be used to enumerate or mark messages read outside an authorized relationship; do not break access to an already-created conversation without a policy decision. |
| Inbox | `backend/src/routes/messages.ts` GET `/` | Already restricted to sender/recipient rows for authenticated user; preserve. |
| Teacher grants | `backend/src/utils/teacherAuthorization.ts` | Reuse `loadTeacherGrants`, `accessibleClasses`, `subjectScopeForClass`, and `isTeacherAuthorized`; do not read legacy teacher columns/claims. |
| Messaging regression | `tests/backend-teacher-messaging-roster-scope.integration.test.mts`, `tests/backend-messages-rbac.test.mts` | Extend or add focused approved-assignment, forgery, enumeration, and delivery assertions. |
| CI | `.github/workflows/backend-teacher-messaging-roster-scope.yml`, `.github/workflows/messages-rbac.yml` | Ensure relevant changed files trigger these tests and backend typecheck. |

## Confirmed authorization gaps

1. `getMessageableUsers()` currently builds teacher scope from `assignedTeacherClasses(user)`, `assigned_class_subjects`, and `assigned_class`. Those are legacy user/token-derived fields and are not authoritative after T-003A-04.
2. The teacher contact SQL includes every active teacher in the same school. This permits broad teacher discovery rather than a narrowly defined approved-assignment union.
3. Teacher-to-student contacts are currently built from legacy class-name lists. Subject-only teacher contact visibility is class-wide rather than exact approved (class, subject) scope; the current message domain has no subject discriminator, so the policy for student contact eligibility must be made explicit and fail closed where a recipient cannot be tied to an authorized assignment.
4. Parent contacts are currently based on legacy class-teacher fields. The correct basis is an approved class-teacher grant plus the student's active report-roster class in the same school.
5. POST `/messages` checks recipient membership using the same discovery helper, which is a useful server-side control, but inherits all of the above discovery gaps. Push is sent only after insert and uses the authorized contact result.
6. Existing role-specific contact relationships, school scoping, username redaction for teacher-visible administrators, active-account filtering, the 30-per-minute authenticated-user limiter, schema validation, inbox ownership, and push failure isolation must be preserved.
7. Existing integration tests create legacy assignment fixtures (including a `teacher_class_subjects` row); they need approved `teacher_assignments` fixtures to test the current authorization model rather than the deprecated one.

## Implementation boundary

Only messaging route/utility code, messaging-specific tests, and messaging workflow files are in scope. Do not edit attendance, academic, score, progression, or report authorization routes. The central `teacherAuthorization.ts` API is reused without changing its policy unless a narrowly scoped messaging operation is demonstrably required; any such policy addition must be reviewed separately.

No runtime behavior is changed by this checkpoint.
