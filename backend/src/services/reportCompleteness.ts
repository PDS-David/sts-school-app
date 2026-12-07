import { query } from '../db/pool.js';
import {
  accessibleClasses,
  isClassTeacherFor,
  loadTeacherGrants,
  type Queryable,
  type TeacherGrants,
} from '../utils/teacherAuthorization.js';

export type MissingScoreComponent = 'ca1' | 'ca2' | 'exam';
export type SubjectAssessmentStatus = 'complete' | 'partial' | 'unmarked' | 'missing_assessment';
export type StudentTermCompletenessStatus = 'complete' | 'incomplete' | 'curriculum_unavailable';

export interface CompletenessSubject {
  subject_id: number;
  subject_name: string;
  has_score_record: boolean;
  ca1: number | null;
  ca2: number | null;
  exam: number | null;
  total: number | null;
  grade: string | null;
  missing_components: MissingScoreComponent[];
  is_complete: boolean;
  status: SubjectAssessmentStatus;
}

export interface StudentTermCompleteness {
  student_id: string;
  student_name: string;
  admission_number: string | null;
  class_name: string;
  term_id: number;
  term_name: string;
  expected_subject_count: number;
  complete_subject_count: number;
  incomplete_subject_count: number;
  subjects: CompletenessSubject[];
  is_complete: boolean;
  status: StudentTermCompletenessStatus;
}

export interface CompletenessSummary {
  student_count: number;
  student_term_count: number;
  expected_subject_assessments: number;
  complete_subject_assessments: number;
  incomplete_subject_assessments: number;
}

/** Authorization is resolved from approved assignments inside the service, never accepted as caller-supplied grants. */
export interface StudentTermCompletenessInput {
  schoolCode: string;
  termIds: number[];
  /** Optional narrowing only; cannot widen the caller's school or teacher grants. */
  studentIds?: string[] | null;
  className?: string | null;
  /** PDF-only gate: ignore curriculum subjects until a teacher enters a component. */
  onlyEnteredAssessments?: boolean;
  access: { role: 'admin' | 'teacher'; userId: string };
}

interface CompletenessDbRow {
  student_id: string;
  full_name: string;
  admission_number: string | null;
  class_name: string;
  term_id: number | string;
  term_name: string;
  subject_id: number | string | null;
  subject_name: string | null;
  score_id: number | string | null;
  ca1: number | string | null;
  ca2: number | string | null;
  exam: number | string | null;
  total: number | string | null;
  grade: string | null;
}

const db: Queryable = { query: async (sql, params) => query(sql, params) };
const numericOrNull = (value: number | string | null): number | null =>
  value === null ? null : Number(value);

export interface ExpectedCurriculumSubject {
  id: number;
  name: string;
}

interface ExpectedCurriculumSubjectDbRow {
  id: number | string;
  name: string;
}

/** Canonical expected-subject lookup shared by term and session report consumers. */
export async function getExpectedCurriculumSubjects(
  schoolCode: string,
  className: string,
  subjectIds: number[] | null = null,
): Promise<ExpectedCurriculumSubject[]> {
  const { rows } = await query(
    `SELECT DISTINCT selected_subject.id, selected_subject.name
       FROM (
         SELECT s.id, s.name
           FROM teacher_class_subject_overrides o
           JOIN classes c ON c.id=o.class_id AND c.school_code=o.school_code
           JOIN subjects s ON s.id=o.subject_id AND s.school_code=o.school_code
          WHERE o.school_code=$1 AND c.name=$2 AND o.is_active=TRUE
         UNION
         SELECT s.id, s.name
           FROM teacher_assignments ta
           JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
           JOIN subjects s ON s.id=ta.subject_id AND s.school_code=ta.school_code
          WHERE ta.school_code=$1 AND c.name=$2
            AND ta.role='subject_teacher' AND ta.status='approved'
            AND NOT EXISTS (
              SELECT 1 FROM teacher_assignments ct
               WHERE ct.school_code=ta.school_code AND ct.class_id=ta.class_id
                 AND ct.role='class_teacher' AND ct.status='approved'
            )
       ) selected_subject
      WHERE ($3::int[] IS NULL OR selected_subject.id=ANY($3::int[]))
      ORDER BY selected_subject.name`,
    [schoolCode, className, subjectIds],
  );
  return (rows as ExpectedCurriculumSubjectDbRow[]).map(row => ({
    id: Number(row.id),
    name: String(row.name),
  }));
}

/**
 * Return completeness for students in the active physical report roster.
 *
 * Expected subjects are sourced from the class teacher's explicit subject selections,
 * or (for subject-only classes) the exact approved subject-teacher allocations. NERDC
 * lesson-package activation is not a prerequisite for physical report subjects.
 *
 * Teacher access is resolved here from approved teacher_assignments. The supplied
 * school is mandatory and must match the teacher's grants; class/subject filters only
 * narrow that approved scope. No caller-provided grants or subject IDs are trusted.
 */
export async function getStudentTermCompleteness(
  input: StudentTermCompletenessInput,
): Promise<StudentTermCompleteness[]> {
  const { schoolCode, termIds } = input;
  if (!schoolCode || !termIds.length) return [];

  let grants: TeacherGrants | null = null;
  let allowedClasses: string[] | null = null;
  if (input.access.role === 'teacher') {
    grants = await loadTeacherGrants(db, input.access.userId, schoolCode);
    if (grants.schoolCode !== schoolCode) return [];
    allowedClasses = accessibleClasses(grants);
    if (!allowedClasses.length) return [];
    if (input.className && !allowedClasses.includes(input.className)) return [];
  }

  const requestedClass = input.className ?? null;
  const { rows: rawRows } = await db.query(
    `SELECT st.id AS student_id, st.full_name, st.admission_number,
            rrm.class_name, t.id AS term_id, t.name AS term_name,
            expected.subject_id, expected.subject_name,
            sc.id AS score_id, sc.ca1, sc.ca2, sc.exam, sc.total, sc.grade
       FROM students st
       JOIN report_roster_memberships rrm ON rrm.student_id=st.id AND rrm.status='active'
       JOIN terms t ON t.school_code=st.school_code AND t.id=ANY($2::int[])
       LEFT JOIN LATERAL (
         SELECT DISTINCT selected_subject.subject_id, selected_subject.subject_name
           FROM (
             SELECT s.id AS subject_id, s.name AS subject_name
               FROM teacher_class_subject_overrides o
               JOIN classes c ON c.id=o.class_id AND c.school_code=o.school_code
               JOIN subjects s ON s.id=o.subject_id AND s.school_code=o.school_code
              WHERE o.school_code=st.school_code AND c.name=rrm.class_name AND o.is_active=TRUE
             UNION
             SELECT s.id AS subject_id, s.name AS subject_name
               FROM teacher_assignments ta
               JOIN classes c ON c.id=ta.class_id AND c.school_code=ta.school_code
               JOIN subjects s ON s.id=ta.subject_id AND s.school_code=ta.school_code
              WHERE ta.school_code=st.school_code AND c.name=rrm.class_name
                AND ta.role='subject_teacher' AND ta.status='approved'
                AND NOT EXISTS (
                  SELECT 1 FROM teacher_assignments ct
                   WHERE ct.school_code=ta.school_code AND ct.class_id=ta.class_id
                     AND ct.role='class_teacher' AND ct.status='approved'
                )
           ) selected_subject
       ) expected ON TRUE
       LEFT JOIN scores sc
         ON sc.student_id=st.id AND sc.subject_id=expected.subject_id AND sc.term_id=t.id
      WHERE st.school_code=$1 AND st.deleted_at IS NULL
        AND ($3::uuid[] IS NULL OR st.id=ANY($3::uuid[]))
        AND ($4::text IS NULL OR rrm.class_name=$4)
        AND ($5::text[] IS NULL OR rrm.class_name=ANY($5::text[]))
      ORDER BY rrm.class_name, st.full_name, t.id, expected.subject_name`,
    [schoolCode, termIds, input.studentIds ?? null, requestedClass, allowedClasses],
  );
  const rows = rawRows as CompletenessDbRow[];
  const grouped = new Map<string, StudentTermCompleteness>();

  for (const row of rows) {
    const key = `${row.student_id}:${row.term_id}`;
    if (!grouped.has(key)) grouped.set(key, {
      student_id: row.student_id,
      student_name: row.full_name,
      admission_number: row.admission_number,
      class_name: row.class_name,
      term_id: Number(row.term_id),
      term_name: row.term_name,
      expected_subject_count: 0,
      complete_subject_count: 0,
      incomplete_subject_count: 0,
      subjects: [],
      is_complete: false,
      status: 'curriculum_unavailable',
    });

    if (row.subject_id == null) continue;
    const allowedSubjects = grants && !isClassTeacherFor(grants, row.class_name)
      ? (grants.subjectGrants[row.class_name] ?? []) : null;
    if (allowedSubjects && !allowedSubjects.includes(Number(row.subject_id))) continue;

    // A curriculum subject is not a required assessment until a teacher has
    // explicitly entered at least one component for this student/term.
    // Numeric zero is an entered value; a missing score row or an all-NULL
    // score row is not. Once started, the assessment remains incomplete until
    // every component (CA1, CA2 and exam) is present.
    const hasEnteredValue = [row.ca1, row.ca2, row.exam]
      .some(value => value !== null && value !== undefined);
    if (input.onlyEnteredAssessments && (row.score_id == null || !hasEnteredValue)) continue;

    const missing = (['ca1', 'ca2', 'exam'] as const)
      .filter(keyName => row[keyName] === null || row[keyName] === undefined);
    const complete = row.score_id != null && missing.length === 0;
    const item = grouped.get(key)!;
    item.expected_subject_count += 1;
    if (complete) item.complete_subject_count += 1;
    item.subjects.push({
      subject_id: Number(row.subject_id),
      subject_name: row.subject_name!,
      has_score_record: row.score_id != null,
      ca1: numericOrNull(row.ca1),
      ca2: numericOrNull(row.ca2),
      exam: numericOrNull(row.exam),
      total: numericOrNull(row.total),
      grade: row.grade,
      missing_components: [...missing],
      is_complete: complete,
      status: complete ? 'complete' : row.score_id == null ? 'missing_assessment' : missing.length === 3 ? 'unmarked' : 'partial',
    });
  }

  return [...grouped.values()].map(item => {
    item.incomplete_subject_count = item.expected_subject_count - item.complete_subject_count;
    item.is_complete = input.onlyEnteredAssessments
      ? item.complete_subject_count === item.expected_subject_count
      : item.expected_subject_count > 0 && item.complete_subject_count === item.expected_subject_count;
    item.status = item.expected_subject_count === 0
      ? (input.onlyEnteredAssessments ? 'complete' : 'curriculum_unavailable')
      : item.is_complete ? 'complete' : 'incomplete';
    return item;
  });
}

export function summarizeCompleteness(items: readonly StudentTermCompleteness[]): CompletenessSummary {
  const studentIds = new Set(items.map(item => item.student_id));
  return items.reduce<CompletenessSummary>((sum, item) => ({
    student_count: studentIds.size,
    student_term_count: items.length,
    expected_subject_assessments: sum.expected_subject_assessments + item.expected_subject_count,
    complete_subject_assessments: sum.complete_subject_assessments + item.complete_subject_count,
    incomplete_subject_assessments: sum.incomplete_subject_assessments + item.incomplete_subject_count,
  }), {
    student_count: studentIds.size,
    student_term_count: items.length,
    expected_subject_assessments: 0,
    complete_subject_assessments: 0,
    incomplete_subject_assessments: 0,
  });
}

export interface SessionTermCompletenessInput {
  terms: ReadonlyArray<{ id: number; name: string }>;
  expectedSubjectCount: number;
  completedSubjectCounts: ReadonlyArray<number>;
  completeSessionSubjectCount: number;
}

export interface SessionTermCompleteness {
  term_id: number;
  term_name: string;
  expected_subject_count: number;
  completed_subject_count: number;
  incomplete_subject_count: number;
  status: 'complete' | 'incomplete' | 'curriculum_unavailable';
}

export interface SessionCompleteness {
  terms_present: number;
  missing_term_count: number;
  expected_assessments: number;
  completed_assessments: number;
  incomplete_assessments: number;
  missing_term_assessments: number;
  expected_subject_count: number;
  complete_subject_count: number;
  incomplete_subject_count: number;
  is_complete_session: boolean;
  session_status: 'complete' | 'missing_terms' | 'incomplete_assessments' | 'curriculum_unavailable';
  term_completeness: SessionTermCompleteness[];
}

/** Keep missing academic terms separate from incomplete marks; missing_terms retains precedence. */
export function summarizeSessionCompleteness(input: SessionTermCompletenessInput): SessionCompleteness {
  const { terms, expectedSubjectCount, completedSubjectCounts, completeSessionSubjectCount } = input;
  const missingTermCount = Math.max(0, 3 - terms.length);
  const termCompleteness = terms.map((term, index): SessionTermCompleteness => {
    const completed = completedSubjectCounts[index] ?? 0;
    return {
      term_id: term.id,
      term_name: term.name,
      expected_subject_count: expectedSubjectCount,
      completed_subject_count: completed,
      incomplete_subject_count: Math.max(0, expectedSubjectCount - completed),
      status: expectedSubjectCount === 0 ? 'curriculum_unavailable'
        : completed === expectedSubjectCount ? 'complete' : 'incomplete',
    };
  });
  const completedAssessments = termCompleteness.reduce((sum, term) => sum + term.completed_subject_count, 0);
  const incompleteAssessments = termCompleteness.reduce((sum, term) => sum + term.incomplete_subject_count, 0);
  const sessionStatus = expectedSubjectCount === 0 ? 'curriculum_unavailable'
    : terms.length < 3 ? 'missing_terms'
      : incompleteAssessments > 0 ? 'incomplete_assessments' : 'complete';
  return {
    terms_present: terms.length,
    missing_term_count: missingTermCount,
    expected_assessments: expectedSubjectCount * 3,
    completed_assessments: completedAssessments,
    incomplete_assessments: incompleteAssessments,
    missing_term_assessments: expectedSubjectCount * missingTermCount,
    expected_subject_count: expectedSubjectCount,
    complete_subject_count: completeSessionSubjectCount,
    incomplete_subject_count: Math.max(0, expectedSubjectCount - completeSessionSubjectCount),
    is_complete_session: terms.length === 3 && expectedSubjectCount > 0 && incompleteAssessments === 0,
    session_status: sessionStatus,
    term_completeness: termCompleteness,
  };
}
