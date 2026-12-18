export type StudentLearningSubject = {
  id: number | null;
  name: string;
  subject_slug?: string;
  class_name?: string;
  delivery_mode?: string;
};

type CatalogueSubject = { id: number; name: string; [key: string]: unknown };
type AvailableTopic = { subject_id?: number | string | null };
type PackageSubject = {
  canonical_subject?: string;
  subject_slug?: string;
  class_name?: string;
  delivery_mode?: string;
};

const normalizeSubjectName = (value: unknown): string =>
  String(value ?? '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('en');

/**
 * Build the learner's subject picker from the server-authorised content sources.
 * The school-wide subject catalogue is reference data, not proof that a subject
 * has learning material for this learner's class. Database topics and verified
 * SS1/SS23 package delivery are the only sources that make a subject visible.
 */
export function buildStudentLearningSubjects(args: {
  schoolSubjects: CatalogueSubject[];
  availableTopics: AvailableTopic[];
  ss1Lessons: PackageSubject[];
  ss23Subjects: PackageSubject[];
}): StudentLearningSubject[] {
  const topicSubjectIds = new Set(
    args.availableTopics
      .map(topic => Number(topic.subject_id))
      .filter(id => Number.isSafeInteger(id) && id > 0),
  );
  const packageNames = new Set(
    [...args.ss1Lessons, ...args.ss23Subjects]
      .map(item => normalizeSubjectName(item.canonical_subject))
      .filter(Boolean),
  );
  const result: StudentLearningSubject[] = [];
  const seen = new Set<string>();

  for (const subject of args.schoolSubjects) {
    const name = normalizeSubjectName(subject.name);
    if (!name || (!topicSubjectIds.has(Number(subject.id)) && !packageNames.has(name)) || seen.has(name)) continue;
    result.push({ ...subject, id: Number(subject.id), name: String(subject.name).trim() });
    seen.add(name);
  }

  for (const item of args.ss1Lessons) {
    const name = normalizeSubjectName(item.canonical_subject);
    if (!name || seen.has(name)) continue;
    result.push({
      id: null,
      name: String(item.canonical_subject).trim(),
      subject_slug: item.subject_slug,
      class_name: 'SS 1',
      delivery_mode: 'SS1_PACKAGE',
    });
    seen.add(name);
  }

  for (const item of args.ss23Subjects) {
    const name = normalizeSubjectName(item.canonical_subject);
    if (!name || seen.has(name)) continue;
    result.push({
      id: null,
      name: String(item.canonical_subject).trim(),
      subject_slug: item.subject_slug,
      class_name: item.class_name,
      delivery_mode: item.delivery_mode,
    });
    seen.add(name);
  }

  return result.sort((a, b) => a.name.localeCompare(b.name));
}
