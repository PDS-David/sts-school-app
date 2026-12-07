// Pure helpers for the teacher Promote / Retain / Demote / Remove screen. Kept free of
// React Native imports so they can be unit-tested directly.

/** Physical classes the backend has approved for class-teacher operations. */
export interface RosterStudent {
  id: string;
  class_name: string;
}

export function promotionClassOptions(classNames: string[] | null | undefined): string[] {
  return [...new Set((classNames ?? [])
    .filter((name): name is string => typeof name === 'string' && !!name.trim())
    .map(name => name.trim()))];
}

/** The class the screen is acting on. A single class is selected automatically;
 * with several, nothing is selected until the teacher chooses one. A selection
 * that is no longer one of the teacher's classes resolves to null. */
export function resolveSelectedClass(options: string[], selected: string | null): string | null {
  if (options.length === 1) return options[0];
  return selected && options.includes(selected) ? selected : null;
}

/** Defence in depth: keep only students that belong to the selected class. */
export function studentsInClass<T extends RosterStudent>(students: T[], className: string | null): T[] {
  return className ? students.filter(student => student.class_name === className) : [];
}

/** Decisions the server reports for the current academic year (GET /students → roster_decision). */
export interface DecisionState {
  roster_decision?: string | null;
  admin_only_promotion?: boolean;
  can_demote?: boolean;
}

export type TeacherRosterAction = 'retain' | 'promote' | 'demote' | 'remove';

/** Text for a student's standing decision this academic year, or null when undecided. */
export function decisionLabel(decision: string | null | undefined): string | null {
  switch (decision) {
    case 'retain': return 'Retained this academic year';
    case 'promote': return 'Promoted this academic year';
    case 'demote': return 'Demoted this academic year';
    case 'promoted_in': return 'Promoted into this class this academic year';
    case 'remove': return 'Removed this academic year';
    default: return null;
  }
}

/** The decision buttons to offer. Every active student can be promoted, demoted or
 * retained by the class teacher at any time, whether they have just been promoted,
 * demoted or retained, or have no decision yet. The only things withheld are:
 * - Retain for a student already retained this academic year (it would change nothing);
 * - Remove while another decision stands for the year (the server refuses it);
 * - Promote when it would move the student into another school (Primary 6 → JSS 1),
 *   which is administrator-only;
 * - Demote when there is no previous class to move to.
 * A removed student is no longer on the roster, so nothing is offered. */
export function availableActions(student: DecisionState): TeacherRosterAction[] {
  if (student.roster_decision === 'remove') return [];
  const decided = !!decisionLabel(student.roster_decision);
  const actions: TeacherRosterAction[] = [];
  if (student.roster_decision !== 'retain') actions.push('retain');
  if (!student.admin_only_promotion) actions.push('promote');
  if (student.can_demote) actions.push('demote');
  if (!decided) actions.push('remove');
  return actions;
}

export const ADMIN_ONLY_PROMOTION_NOTE =
  'Promotion out of this class moves the student into another school, so an administrator does it. You can still retain or demote the student here.';
