/**
 * Which accounts a login attempt may be checked against.
 *
 * Teacher usernames may repeat across schools (class-teacher usernames are
 * derived from the class name, so every school's "JSS 1" teacher is `jss1`).
 * Every other role has a globally unique username. A typed PIN is therefore
 * only ever checked against accounts that the school context allows, and a
 * username that still matches more than one account is refused outright:
 * the server never tries several accounts' PINs and logs in whichever one
 * happens to match.
 *
 * Rules (pure; no database access):
 *   - A school was supplied: teacher rows from any OTHER school are dropped,
 *     even when the username is unique. A teacher can never be authenticated
 *     against a school they did not select.
 *   - No school was supplied: all rows are kept, so a teacher whose username
 *     is unique can still sign in from a client that sends no school.
 *   - Non-teacher rows are never filtered by school (their usernames are
 *     globally unique and admins may have no school), so their existing
 *     behaviour is unchanged.
 *   - More than one row left: nothing is verified.
 *       * `school_required` when no school was supplied and at least two
 *         teacher accounts share the username (choosing a school resolves it);
 *       * `ambiguous` otherwise (a school cannot resolve it; an administrator
 *         must fix the duplicate).
 */
export interface LoginLookupRow {
  role: string;
  school_code: string | null;
}

export type LoginCandidateResolution<T extends LoginLookupRow> =
  | { kind: 'candidates'; candidates: T[] }
  | { kind: 'school_required' }
  | { kind: 'ambiguous' };

/** The school code a client sent, or null when it sent none (or not a string). */
export function normalizeLoginSchool(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

export function resolveLoginCandidates<T extends LoginLookupRow>(
  rows: readonly T[],
  school: string | null,
): LoginCandidateResolution<T> {
  const remaining = school === null
    ? [...rows]
    : rows.filter((u) => u.role !== 'teacher' || u.school_code === school);
  if (remaining.length <= 1) return { kind: 'candidates', candidates: remaining };
  const teacherRows = remaining.filter((u) => u.role === 'teacher').length;
  if (school === null && teacherRows >= 2) return { kind: 'school_required' };
  return { kind: 'ambiguous' };
}

export const SCHOOL_REQUIRED_CODE = 'SCHOOL_REQUIRED';
export const SCHOOL_REQUIRED_MESSAGE =
  'More than one school uses this username. Select your school from the list and sign in again.';
