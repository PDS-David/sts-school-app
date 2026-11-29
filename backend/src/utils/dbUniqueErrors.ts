/**
 * Reusable mapping for PostgreSQL unique-violation errors (SQLSTATE 23505).
 *
 * WHY THIS EXISTS
 * The `pg` driver attaches structured fields to a database error: `code`,
 * `constraint` (the violated constraint OR unique index name), `table`,
 * `schema` and a human-readable, server-localised `detail`. Callers used to
 * read `detail` with `/Key \(([^)]+)\)/`, which assumes the key is a plain
 * column list. For an EXPRESSION index such as
 *   CREATE UNIQUE INDEX ... ON users (lower(username)) WHERE role <> 'teacher'
 * PostgreSQL reports `Key (lower((username)::text))=(mary) already exists.`
 * and that regex captures the broken fragment `lower((username`.
 *
 * RULES
 *   1. Classify by `constraint` (the index name). It is identical for column
 *      and expression indexes and is not localised.
 *   2. `detail` is best-effort, display/diagnostic only. Parsing it never
 *      throws and never decides a classification on its own, except the
 *      guarded `users` + "username" fallback in isUsernameUniqueViolation()
 *      for an index this code does not know yet.
 *   3. Anything that is not a 23505 (or is not an object) maps to null so
 *      callers rethrow it unchanged.
 */

export const UNIQUE_VIOLATION = '23505';

export interface UniqueViolation {
  constraint: string | null;
  table: string | null;
  schema: string | null;
  /** Raw server detail (may be localised); null when absent. */
  detail: string | null;
  /**
   * The comma-separated entries of the `Key (...)` list, split at top level so
   * `lower((username)::text)` stays ONE entry. Null when `detail` is absent or
   * does not have the `Key (...)=(...)` shape (e.g. a non-English server).
   */
  keyEntries: string[] | null;
  /**
   * The entries as plain column names, only when EVERY entry is a plain
   * (optionally double-quoted) identifier. Null for expression indexes.
   */
  keyColumns: string[] | null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Split on commas that are not nested inside parentheses or double quotes. */
function splitTopLevel(list: string): string[] {
  const entries: string[] = [];
  let depth = 0;
  let inQuotes = false;
  let current = '';
  for (const ch of list) {
    if (ch === '"') inQuotes = !inQuotes;
    if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        entries.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  entries.push(current.trim());
  return entries.filter((e) => e.length > 0);
}

/** Extract the key list from `Key (<list>)=(<values>) already exists.`; null if the shape differs. */
export function parseKeyEntries(detail: string | null): string[] | null {
  if (!detail || !detail.startsWith('Key (')) return null;
  // The first ")=(" ends the key list. Expression keys contain ")" but never ")=(".
  const end = detail.indexOf(')=(');
  if (end < 'Key ('.length) return null;
  const entries = splitTopLevel(detail.slice('Key ('.length, end));
  return entries.length ? entries : null;
}

const PLAIN_IDENTIFIER = /^(?:[A-Za-z_][A-Za-z0-9_$]*|"(?:[^"]|"")+")$/;

function plainColumns(entries: string[] | null): string[] | null {
  if (!entries || !entries.every((e) => PLAIN_IDENTIFIER.test(e))) return null;
  return entries.map((e) => (e.startsWith('"') ? e.slice(1, -1).replace(/""/g, '"') : e));
}

/**
 * Returns structured information when `error` itself is a PostgreSQL unique
 * violation; otherwise null. Only the top-level error is inspected: a driver
 * error wrapped inside another error (`cause`) is deliberately NOT unwrapped,
 * so wrapping behaviour of existing callers does not change.
 */
export function parseUniqueViolation(error: unknown): UniqueViolation | null {
  if (!error || typeof error !== 'object') return null;
  const e = error as Record<string, unknown>;
  if (e.code !== UNIQUE_VIOLATION) return null;
  const detail = asString(e.detail);
  const keyEntries = parseKeyEntries(detail);
  return {
    constraint: asString(e.constraint),
    table: asString(e.table),
    schema: asString(e.schema),
    detail,
    keyEntries,
    keyColumns: plainColumns(keyEntries),
  };
}

export function isUniqueViolation(error: unknown): boolean {
  return parseUniqueViolation(error) !== null;
}

/**
 * Map a unique violation to a caller-defined result by constraint/index name.
 * Returns null when the error is not a unique violation, or when its
 * constraint is not in `byConstraint` and `fallback` (if any) returns null.
 * Own-property lookup only: a constraint named like an Object.prototype member
 * can never match by accident.
 */
export function mapUniqueViolation<T>(
  error: unknown,
  byConstraint: Readonly<Record<string, T>>,
  fallback?: (violation: UniqueViolation) => T | null,
): T | null {
  const violation = parseUniqueViolation(error);
  if (!violation) return null;
  if (violation.constraint && Object.hasOwn(byConstraint, violation.constraint)) {
    return byConstraint[violation.constraint];
  }
  return fallback ? fallback(violation) : null;
}

/** True when the violation is of exactly this constraint/index. */
export function isUniqueViolationOf(error: unknown, constraint: string): boolean {
  return parseUniqueViolation(error)?.constraint === constraint;
}

// ── usernames ────────────────────────────────────────────────────────────────

/**
 * Unique indexes whose violation means "this username is taken".
 * `users_username_global_norm_uq` is the index proposed by the HELD migration
 * docs/auth/held/0021_global_username_unique.sql.HELD. It is NOT applied; it
 * is listed so the mapping keeps working, unchanged, if it ever is.
 */
export const USERNAME_UNIQUE_CONSTRAINTS: readonly string[] = [
  'users_username_global_non_teacher_uq',
  'users_teacher_school_username_uq',
  'users_username_global_norm_uq',
];

const USERNAME_WORD = /\busername\b/i;

/**
 * Did this error come from a duplicate username?
 *   - known index name                                     -> true
 *   - unknown/missing index name, but the violation is on `users` and the key
 *     list (plain column OR expression) mentions `username`  -> true
 *   - anything else, including a 23505 whose key could not be read -> false
 */
export function isUsernameUniqueViolation(error: unknown): boolean {
  const v = parseUniqueViolation(error);
  if (!v) return false;
  if (v.constraint && USERNAME_UNIQUE_CONSTRAINTS.includes(v.constraint)) return true;
  return v.table === 'users' && !!v.keyEntries && v.keyEntries.some((entry) => USERNAME_WORD.test(entry));
}

// ── generic HTTP message ─────────────────────────────────────────────────────

/**
 * The field name to show a person for a unique violation: 'username' for a
 * username index; the plain column list ("admission_number",
 * "school_code, name") otherwise; null when the key is an expression this
 * code does not recognise or could not be read.
 */
export function uniqueViolationField(error: unknown): string | null {
  const v = parseUniqueViolation(error);
  if (!v) return null;
  if (isUsernameUniqueViolation(error)) return 'username';
  return v.keyColumns ? v.keyColumns.join(', ') : null;
}

/**
 * The 409 message the API shows for an unhandled unique violation, or null when
 * `error` is not one. Same wording as before for plain-column keys.
 */
export function uniqueViolationMessage(error: unknown): string | null {
  if (!isUniqueViolation(error)) return null;
  const field = uniqueViolationField(error) ?? 'value';
  return `That ${field.replace(/_/g, ' ')} is already in use.`;
}
