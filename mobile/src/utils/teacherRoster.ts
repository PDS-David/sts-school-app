export interface TeacherRosterStudent {
  id: string;
  full_name: string;
  admission_number: string | null;
  class_name: string;
  roster_decision?: string | null;
  admin_only_promotion?: boolean;
}

export interface TeacherRosterClass {
  name: string;
  students: TeacherRosterStudent[];
}

export function getTeacherRosterClassNames(data: { classes?: Array<{ name?: string | null }> }): string[] {
  return [...new Set((data.classes ?? [])
    .map(item => String(item.name ?? '').trim())
    .filter(Boolean))];
}

/** Keep only students returned for the teacher's approved class scope. */
export function groupTeacherRoster(
  classNames: string[],
  students: TeacherRosterStudent[],
): TeacherRosterClass[] {
  const allowed = new Set(classNames);
  return classNames.map(name => ({
    name,
    students: students
      .filter(student => student.class_name === name && allowed.has(student.class_name))
      .sort((a, b) => a.full_name.localeCompare(b.full_name)),
  }));
}

export function progressionTargets(classNames: string[], currentClass: string): {
  previousClass: string | null;
  nextClass: string | null;
} {
  const index = classNames.indexOf(currentClass);
  if (index < 0) return { previousClass: null, nextClass: null };
  return {
    previousClass: index > 0 ? classNames[index - 1] : null,
    nextClass: index < classNames.length - 1 ? classNames[index + 1] : null,
  };
}
