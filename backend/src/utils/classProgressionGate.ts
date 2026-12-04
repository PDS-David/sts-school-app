export interface ProgressionQueryable {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
}

export const CLASS_PROGRESSION_REQUIRED_MESSAGE =
  'The class teacher must first save a promote, retain or demote decision for this student before any teacher can record attendance or academic reports.';

export async function hasSavedClassProgression(
  db: ProgressionQueryable,
  studentId: string,
  schoolCode: string | null | undefined,
): Promise<boolean> {
  if (!schoolCode) return false;
  const { rows: currentTerms } = await db.query(
    'SELECT academic_year FROM terms WHERE school_code=$1 AND is_current=TRUE ORDER BY id DESC LIMIT 1 FOR SHARE',
    [schoolCode],
  );
  const academicYear = String(currentTerms[0]?.academic_year ?? '(no current term)');
  const { rows: events } = await db.query(
    \`SELECT details->>'decision' AS decision, details->>'action' AS action
       FROM report_roster_membership_events
      WHERE student_id=$1 AND details->>'academic_year'=$2
      ORDER BY id DESC LIMIT 1\`,
    [studentId, academicYear],
  );
  const decision = String(events[0]?.decision ?? '');
  const action = String(events[0]?.action ?? '');
  // A demotion is recorded as a corrective class_changed event with decision=null
  // and action='demote'. It is still a saved progression decision for reporting.
  return ['promote', 'retain', 'demote', 'promoted_in'].includes(decision) || action === 'demote';
}
