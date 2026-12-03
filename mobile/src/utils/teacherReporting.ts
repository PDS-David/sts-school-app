/**
 * Teacher report navigation is always view-only. The report endpoint applies
 * the approved class/subject assignment for the selected student's class.
 */
export function teacherStudentReportDestination(
  role: string | null | undefined,
): 'StudentDetail' | 'TeacherReport' {
  return role === 'teacher' ? 'TeacherReport' : 'StudentDetail';
}

export function hasTeacherClassReportingAccess(approvedClassTeacherClasses: readonly string[]): boolean {
  return approvedClassTeacherClasses.length > 0;
}
