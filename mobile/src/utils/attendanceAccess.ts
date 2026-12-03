/**
 * Who may see the Attendance menu: a teacher with at least one APPROVED class-teacher assignment.
 * The server decides this (GET /academic/classes?scope=attendance reads approved teacher_assignments);
 * the legacy users.assigned_class field is never consulted, and subject-only assignments do not count.
 */
export type AttendanceAccessStatus = 'loading' | 'ready' | 'error';

export interface AttendanceAccessState {
  status: AttendanceAccessStatus;
  /** Classes the teacher may take attendance for, one entry per class. */
  classes: string[];
}

export const ATTENDANCE_ACCESS_LOADING: AttendanceAccessState = { status: 'loading', classes: [] };

export function attendanceClassesFrom(payload: unknown): string[] {
  const rows = (payload as { classes?: unknown } | null | undefined)?.classes;
  if (!Array.isArray(rows)) return [];
  const names = rows.map((row: any) => (typeof row?.name === 'string' ? row.name.trim() : '')).filter(Boolean);
  return [...new Set(names)].sort();
}

/** The menu entry and route are offered only once the server has confirmed an approved class. */
export function canTakeAttendance(state: AttendanceAccessState): boolean {
  return state.status === 'ready' && state.classes.length > 0;
}
