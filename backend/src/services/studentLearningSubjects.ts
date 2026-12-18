export type TopicSubject = { id: number; name: string };
export type PackageSubject = {
  canonical_subject: string;
  subject_slug: string;
  class_name: string;
  delivery_mode?: string;
};
export type StudentLearningSubject = {
  id: number | null;
  name: string;
  subject_slug?: string;
  class_name?: string;
  delivery_mode?: string;
};

const normalize = (value: unknown) =>
  String(value ?? '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('en');

/**
 * Merge only topic subjects that survived the student delivery projection and
 * subjects from verified package-delivery registries. The school-wide subject
 * catalogue is deliberately not an availability source for student learning.
 */
export function buildStudentLearningSubjects(input: {
  topicSubjects: TopicSubject[];
  ss1Lessons: PackageSubject[];
  ss23Subjects: PackageSubject[];
}): StudentLearningSubject[] {
  const result: StudentLearningSubject[] = [];
  const seen = new Set<string>();

  for (const subject of input.topicSubjects) {
    const key = normalize(subject.name);
    if (!key || seen.has(key)) continue;
    result.push({ id: Number(subject.id), name: String(subject.name).trim() });
    seen.add(key);
  }

  for (const lesson of input.ss1Lessons) {
    const key = normalize(lesson.canonical_subject);
    if (!key || seen.has(key)) continue;
    result.push({
      id: null,
      name: String(lesson.canonical_subject).trim(),
      subject_slug: lesson.subject_slug,
      class_name: 'SS 1',
      delivery_mode: 'SS1_PACKAGE',
    });
    seen.add(key);
  }

  for (const subject of input.ss23Subjects) {
    const key = normalize(subject.canonical_subject);
    if (!key || seen.has(key)) continue;
    result.push({
      id: null,
      name: String(subject.canonical_subject).trim(),
      subject_slug: subject.subject_slug,
      class_name: subject.class_name,
      delivery_mode: subject.delivery_mode,
    });
    seen.add(key);
  }

  return result.sort((a, b) => a.name.localeCompare(b.name));
}
