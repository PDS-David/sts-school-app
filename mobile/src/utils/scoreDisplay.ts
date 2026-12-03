// T-007: an unentered score is NULL, never 0.
//
// Pure helpers (no React / Expo imports, so they can be unit-tested directly). The server
// stores `null` for a component that was never entered and a number, including 0, for one
// that was. These helpers keep the score screens from turning a blank into a zero, in either
// direction: when sending what the teacher typed, and when showing what the server returned.

/** Placeholder shown wherever a mark has not been entered. */
export const NOT_ENTERED = '—';

/** True when the server (or the text box) holds a real mark; a recorded 0 counts as entered. */
export function isEntered(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  return Number.isFinite(Number(value));
}

/** Display a single mark: the number as stored, or the placeholder when not entered. */
export function formatMark(value: unknown): string {
  return isEntered(value) ? String(Number(value)) : NOT_ENTERED;
}

/**
 * Convert what a teacher typed into the API value: a blank box is `null` (not entered),
 * a typed number, including "0", is that number. Callers validate range/format first.
 */
export function toScorePayload(raw: string): number | null {
  return raw.trim() === '' ? null : Number(raw);
}

/** The server's rule: a total exists only once CA1, CA2 and Exam are all entered. */
export function entryTotal(ca1: unknown, ca2: unknown, exam: unknown): number | null {
  return isEntered(ca1) && isEntered(ca2) && isEntered(exam)
    ? Number(ca1) + Number(ca2) + Number(exam)
    : null;
}

/** Combined "CA" column (CA1 + CA2): shown only when both parts were entered. */
export function formatCombinedCa(ca1: unknown, ca2: unknown): string {
  return isEntered(ca1) && isEntered(ca2) ? String(Number(ca1) + Number(ca2)) : NOT_ENTERED;
}

/** Display a total or grade from the server: the placeholder when it does not exist yet. */
export function formatTotal(total: unknown): string {
  return formatMark(total);
}
