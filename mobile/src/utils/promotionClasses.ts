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

/** The decision buttons to offer. A student who already has a decision this academic
 * year gets none (the server refuses a second one). Promotion into another school
 * (Primary 6 → JSS 1) is administrator-only, so it is never offered to the teacher. */
export function availableActions(student: DecisionState): TeacherRosterAction[] {
  if (decisionLabel(student.roster_decision)) {
    return student.can_demote && student.roster_decision !== 'demote' && student.roster_decision !== 'remove'
      ? ['demote'] : [];
  }
  const actions: TeacherRosterAction[] = ['retain'];
  if (!student.admin_only_promotion) actions.push('promote');
  if (student.can_demote) actions.push('demote');
  actions.push('remove');
  return actions;
}

export const ADMIN_ONLY_PROMOTION_NOTE =
  'Promotion out of this class moves the student into another school, so an administrator does it. You can still retain, demote or remove the student.';
