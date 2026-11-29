# Teacher self-registration: username safety and concurrency

Status: investigation + application-level hardening. **No database migration is
included and none has been applied.** Base commit
`a1555e6503551bca4669996ff803a81e5d845564`.

## 1. What "global username uniqueness" actually is today

It is an **application rule, not a database guarantee**, and it is not uniform.

| Layer | Rule |
|---|---|
| `users_username_global_non_teacher_uq` | unique `lower(username)` **where `role <> 'teacher'`** |
| `users_teacher_school_username_uq` | unique `(school_code, lower(username))` **where `role = 'teacher'`** |
| `users_username_norm_idx` | **non-unique** index on `lower(btrim(username))` (login lookup) |
| `users_username_key` | dropped by `0011_teacher_scope_and_school_usernames.sql` |
| `docs/auth/held/0021_global_username_unique.sql.HELD` | `UNIQUE (lower(btrim(username)))` — **held, never applied** |

Consequences, verified against a real PostgreSQL 16 schema built from
`schema.sql` + migrations:

- A teacher in school A and a teacher in school B can share a username (DB allows it).
- A teacher and a student/parent/admin can share a username (**no index spans the two groups**).
- Admin-created class teachers (`classTeacherUsername()`: `'JSS 1'` → `jss1`) are
  *designed* to repeat across schools (comment in migration 0011). A strictly
  global unique index would therefore reject legitimate admin class-teacher
  creation in a second school. This needs an owner decision before any index.
- `db/seed.ts` uses `ON CONFLICT (username)` for demo users; with
  `users_username_key` gone it fails with `infer_arbiter_indexes`. Pre-existing,
  not touched here.

## 2. Can login tell identical usernames apart?

No. `POST /auth/login` selects `lower(btrim(username)) = $1` across **all**
schools, verifies the credential against every candidate, and returns the
generic 401 unless **exactly one** account matches (`matches.length !== 1`).
Only legacy clients that still send `school_code` can disambiguate teachers.
Two accounts with the same username **and the same PIN** both fail to sign in.
Duplicates are therefore an availability and account-confusion problem, not
just cosmetic.

## 3. Account-creation paths and their protection

| Path | Duplicate check | Serialisation | DB backstop |
|---|---|---|---|
| Teacher / student / parent self-register (`registerSelfServiceAccount`) | `lower(btrim(username))` (was exact `username=`) | advisory lock `username-create:<normalised>` (was `self-register-username:<raw>`) | same-school teacher + non-teacher global index only |
| Student self-claim (`claimStudentAccount`) | `lower(btrim(username))` (was exact) | **now the same shared lock**, taken for every candidate suffix (was a different key, `self-claim-username:<base>`, base only) | non-teacher global index |
| Admin `POST /admin/users` (`routes/admin.ts`) | `lower(username)`; **teachers checked only inside their own school** | **none**; check and INSERT are separate statements (check is outside the transaction) | indexes above; a lost race is an unhandled 23505 |
| Parent auto-provisioning (`parentProvisioning.ts`) | exact `username=` | locks the **phone** only | non-teacher global index |
| Seed / bootstrap scripts (`seedAdmin`, `createFirstAdmin`, …) | script-specific | none | indexes above |

Measured on the unchanged base (12 trials per run, 3 runs): teacher
self-registration racing a student self-claim produced **two accounts with one
username in 8–11 of 12 trials**, because the two paths used different lock
keys and the database has no cross-role constraint.

## 4. What this change does (no migration)

- One normalisation: strip spaces, lowercase = `lower(btrim(username))`.
- Teacher self-registration only: 3–30 chars, `[a-z0-9._-]`, must start and end
  alphanumeric (400); reserved system and class-derived names (400); existing
  username in any school/role, including legacy rows stored with spaces or
  capitals (409).
- One shared advisory-lock key across **self-registration (all roles) and
  student self-claim**. Lock order is username → student row, matching
  `registerSelfServiceAccount`, so the shared key does not create a deadlock cycle.
- A lost race against an unlocked path now returns 409 instead of an unhandled
  database error (savepoint + the two username index names).

After the change the same trial produced 0 duplicates in 12 trials, 3 probe
runs plus 5 test runs.

## 5. What remains open (needs a separate, approved change)

1. **Admin-created users and parent auto-provisioning do not take the lock.**
   An advisory lock protects only code that takes it. Admin-vs-self-register
   still depends on the database. The indexes cover only two pairings:
   teacher vs teacher **in the same school**, and non-teacher vs non-teacher.
   Everything else is **unprotected**: teacher vs student/parent/admin, and
   teacher in school A vs teacher in school B.
2. **Reliable global uniqueness requires a database constraint**, e.g. the held
   `UNIQUE (lower(btrim(username)))`. Before any migration:
   - run the read-only production duplicate check from the held file; existing
     duplicates make `CREATE UNIQUE INDEX` fail (it rolls back harmlessly) and
     each must be resolved by the owner, never auto-renamed;
   - decide whether admin class-teacher usernames may repeat across schools
     (today's intent) or must become globally unique (needs a naming rule);
   - consider whether the two older partial indexes stay;
   - build with `CREATE UNIQUE INDEX CONCURRENTLY` outside the migration
     runner's transaction (the runner wraps each migration in one), which is a
     runner change.
3. Admin `POST /admin/users` should do the duplicate check and INSERT in one
   transaction under the shared lock and map 23505 to 409.
4. ~~`classUsernameFromName()` duplicates `classTeacherUsername()` in `admin.ts`~~
   Resolved in Task 5B Stage 1: `admin.ts` now imports `classUsernameFromName()`; a unit
   test fails if a second copy reappears.

## 6. Out of scope and unchanged

PIN policy, sessions, teacher assignments, approval logic, `full_name`
behaviour, login, student/parent/admin registration formats, and all production
configuration and data.

## 7. Task 5B Stage 1 (shared helpers, still no migration)

- Username normalisation stays in `utils/usernames.ts` (`normalizeUsername`);
  the policy in `utils/usernamePolicy.ts` and self-registration build on it.
  `admin.ts` now imports `classUsernameFromName()` instead of keeping a copy.
- `utils/dbUniqueErrors.ts` maps PostgreSQL unique violations (23505) by the
  structured `constraint` field, not by parsing `detail`. For the expression
  indexes above PostgreSQL reports `Key (lower(username))=(...)`; the previous
  `/Key \(([^)]+)\)/` regex in the global error handler turned that into
  "That lower(username is already in use." It now says "That username is
  already in use." Plain-column messages are unchanged.
- No index is created, changed or dropped. The held `0021` migration is untouched.
