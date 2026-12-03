/**
 * Teacher reporting navigation is based on the server's approved
 * class_teacher assignments (GET /academic/classes?scope=attendance).
 * Never infer report authority from legacy user/token assignment fields.
 */
export function isTeacherClassTeacherForClass(
  className: string | null | undefined,
  approvedClassTeacherClasses: readonly string[],
): boolean {
  return typeof className === 'string' && approvedClassTeacherClasses.includes(className);
}

export function teacherStudentReportDestination(
  role: string | null | undefined,
  className: string,
  approvedClassTeacherClasses: readonly string[],
): 'StudentDetail' | 'MyResults' {
  return role === 'teacher' && !isTeacherClassTeacherForClass(className, approvedClassTeacherClasses)
    ? 'MyResults'
    : 'StudentDetail';
}

export function hasTeacherClassReportingAccess(approvedClassTeacherClasses: readonly string[]): boolean {
  return approvedClassTeacherClasses.length > 0;
}
