import { normalizeUsername } from './usernames.js';

/**
 * Username policy for TEACHER SELF-REGISTRATION (POST /auth/self-register,
 * role = teacher). Student and parent self-registration, admin-created users
 * and student self-claims are deliberately not governed by this file.
 *
 * Normalisation (one rule, shared with login and the duplicate check)
 *   strip leading/trailing SPACES, then lowercase
 *   == normalizeUsername() == lower(btrim(username)) in SQL.
 *   Tabs, newlines and other whitespace are NOT trimmed (SQL btrim() would not
 *   trim them either); they are simply invalid inside a username.
 *
 * Format (applied to the normalised value)
 *   - 3 to 30 characters;
 *   - only lowercase ASCII letters, digits, '.', '_' and '-';
 *   - must start and end with a letter or digit;
 *   - no whitespace, no other punctuation, no non-ASCII characters.
 *
 * Reserved (checked against the normalised value, separators ignored)
 *   - system / role words: admin, administrator, root, system, support, staff,
 *     teacher(s), student(s), parent(s), principal, headmaster, headteacher,
 *     bursar, finance, financeadmin, davidadmin, api, null, undefined, and
 *     those role words followed only by digits (teacher1, admin2, ...);
 *   - every username the admin console derives for a class teacher
 *     (classUsernameFromName) for a class in ANY school, so 'JSS 1' reserves
 *     'jss1';
 *   - legacy class aliases pry<N>, primary<N> and grade<N>.
 *
 * Duplicate detection is NOT done here (it needs the database); see
 * registerSelfServiceAccount().
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;

const FORMAT = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/;

export const USERNAME_FORMAT_MESSAGE =
  `Username must be ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters, using only lowercase letters, digits, dots, underscores and hyphens, ` +
  'and must start and end with a letter or digit.';

export type TeacherUsernameCheck = { ok: true; username: string } | { ok: false; error: string };

export function validateTeacherSelfRegistrationUsername(raw: unknown): TeacherUsernameCheck {
  if (typeof raw !== 'string') return { ok: false, error: USERNAME_FORMAT_MESSAGE };
  const username = normalizeUsername(raw);
  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH || !FORMAT.test(username)) {
    return { ok: false, error: USERNAME_FORMAT_MESSAGE };
  }
  return { ok: true, username };
}

/**
 * The username the admin console (routes/admin.ts classTeacherUsername())
 * derives for a class teacher: 'Primary 1' -> 'pry1', 'JSS 1' -> 'jss1',
 * 'SS 3' -> 'ss3', and 'Pre-Nursery' -> 'prenursery'.
 * admin.ts imports this function (single source); a unit test fails if a second copy reappears.
 */
export function classUsernameFromName(className: string): string {
  const normalized = className.toLowerCase().replace(/[^a-z0-9]/g, '');
  const primaryMatch = normalized.match(/^(?:primary|pry)([1-6])$/);
  return primaryMatch ? `pry${primaryMatch[1]}` : normalized;
}

export function reservedUsernamesFromClassNames(classNames: readonly string[]): Set<string> {
  const reserved = new Set<string>();
  for (const name of classNames) {
    const derived = classUsernameFromName(String(name));
    if (derived) reserved.add(derived);
    // Reserve the old Primary<N> spelling as an alias as well, so no self-registered
    // account can claim a username used by earlier admin builds.
    const legacyPrimary = String(name).toLowerCase().replace(/[^a-z0-9]/g, '').match(/^primary([1-6])$/);
    if (legacyPrimary) reserved.add(`primary${legacyPrimary[1]}`);
  }
  return reserved;
}

const RESERVED_WORDS: ReadonlySet<string> = new Set([
  'admin', 'administrator', 'root', 'system', 'support', 'staff',
  'teacher', 'teachers', 'student', 'students', 'parent', 'parents',
  'principal', 'headmaster', 'headteacher', 'bursar', 'finance', 'financeadmin',
  'davidadmin', 'api', 'null', 'undefined',
]);
const RESERVED_WORD_WITH_DIGITS = /^(admin|administrator|teacher|student|parent|finance|principal)\d+$/;
const LEGACY_CLASS_ALIAS = /^(pry|grade)\d{1,2}$|^primary[1-6]$/;

export function isReservedUsername(normalized: string, classReserved: ReadonlySet<string>): boolean {
  // Ignore separators so 'a.d.m.i.n' or 'jss.1' cannot dodge a reserved name.
  const compact = normalized.replace(/[._-]/g, '');
  return RESERVED_WORDS.has(compact)
    || RESERVED_WORD_WITH_DIGITS.test(compact)
    || LEGACY_CLASS_ALIAS.test(compact)
    || classReserved.has(normalized)
    || classReserved.has(compact);
}
