/**
 * T-007: an unentered score component is NULL, never 0.
 *
 * `null` means "not entered"; `0` means "scored zero". The database keeps the same rule
 * (migration 0027 removed DEFAULT 0, and the generated `total` is NULL until all three
 * components exist). These helpers keep the API's grade/total in step with that rule so a
 * partly entered or blank row is never graded or ranked as if it were a real zero.
 */
export type ScoreComponent = number | null;

export interface ScoreComponents {
  ca1: ScoreComponent;
  ca2: ScoreComponent;
  exam: ScoreComponent;
}

/** Treat an omitted field exactly like an explicit null. */
export function normaliseComponent(value: number | null | undefined): ScoreComponent {
  return value === undefined || value === null ? null : value;
}

/** True once every component has been recorded (a recorded 0 counts as recorded). */
export function isScoreComplete(c: ScoreComponents): boolean {
  return c.ca1 !== null && c.ca2 !== null && c.exam !== null;
}

/** Sum of the components, or null while any component is still unentered. Matches scores.total. */
export function scoreTotal(c: ScoreComponents): number | null {
  return isScoreComplete(c) ? (c.ca1 as number) + (c.ca2 as number) + (c.exam as number) : null;
}

/** First component (in CA1, CA2, Exam order) that exceeds its maximum, or null when none do. */
export function firstComponentOverMax(
  c: ScoreComponents,
  max: { ca1_max: number | string; ca2_max: number | string; exam_max: number | string },
): 'ca1' | 'ca2' | 'exam' | null {
  if (c.ca1 !== null && c.ca1 > Number(max.ca1_max)) return 'ca1';
  if (c.ca2 !== null && c.ca2 > Number(max.ca2_max)) return 'ca2';
  if (c.exam !== null && c.exam > Number(max.exam_max)) return 'exam';
  return null;
}
