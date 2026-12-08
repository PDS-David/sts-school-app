/**
 * On-demand class-term PDF planning for the admin Class-term Results screen.
 *
 * Deliberately free of React Native / Expo imports so every rule here can be
 * unit-tested under plain Node (tests/mobile/class-term-pdf.test.mts).
 *
 * Rules:
 *  - A student with no entered scores is "No scores entered": never counted as
 *    complete and never included in the PDF; their names are listed instead.
 *  - Incomplete assessments (or missing attendance) are allowed after a warning;
 *    those cards keep the template's INCOMPLETE notice.
 *  - If any included student's report fails to load, no PDF is produced and the
 *    failed students are named so the admin can retry.
 *  - Results produced for an earlier school/class/term selection are never reused.
 */

export type CompletenessSubjectLike = {
  subject_name: string;
  missing_components?: string[];
  is_complete: boolean;
};

export type CompletenessStudentLike = {
  student_id: string;
  student_name: string;
  admission_number?: string | null;
  is_complete: boolean;
  attendance_missing?: boolean;
  expected_subject_count: number;
  incomplete_subject_count?: number;
  subjects?: CompletenessSubjectLike[];
};

export type StudentPdfStatus = 'complete' | 'incomplete' | 'no_scores';

export const NO_SCORES_LABEL = 'No scores entered';

/** Status shown on the screen and used to decide PDF inclusion. */
export function studentPdfStatus(student: CompletenessStudentLike): StudentPdfStatus {
  const subjects = Array.isArray(student.subjects) ? student.subjects : [];
  // The class gate counts only subjects with at least one entered component, so
  // zero expected subjects means nothing has been entered for this student.
  if (!(Number(student.expected_subject_count) > 0) || subjects.length === 0) return 'no_scores';
  if (student.is_complete === true && student.attendance_missing !== true) return 'complete';
  return 'incomplete';
}

export function statusLabel(status: StudentPdfStatus): string {
  if (status === 'no_scores') return NO_SCORES_LABEL;
  return status === 'complete' ? 'Complete' : 'Incomplete';
}

const byName = (a: string, b: string) =>
  a.localeCompare(b, 'en', { sensitivity: 'base' }) || a.localeCompare(b);

export type ClassPdfPlan<T extends CompletenessStudentLike> = {
  /** Students whose reports go into the PDF, in name order. */
  included: T[];
  /** Included students whose cards will carry the INCOMPLETE notice. */
  incomplete: T[];
  /** Students left out because they have no scores, in name order. */
  noScores: T[];
  completeCount: number;
  canGenerate: boolean;
  /** Why both buttons are disabled; empty when generation is allowed. */
  disabledReason: string;
};

export function planClassPdf<T extends CompletenessStudentLike>(students: readonly T[]): ClassPdfPlan<T> {
  const sorted = [...students].sort((a, b) => byName(a.student_name, b.student_name));
  const included = sorted.filter(student => studentPdfStatus(student) !== 'no_scores');
  const noScores = sorted.filter(student => studentPdfStatus(student) === 'no_scores');
  const incomplete = included.filter(student => studentPdfStatus(student) === 'incomplete');
  const disabledReason = !students.length
    ? 'No active students are on this class roster for the selected term.'
    : !included.length
      ? 'No student in this class has any scores entered for this term, so there is nothing to print or download.'
      : '';
  return {
    included,
    incomplete,
    noScores,
    completeCount: included.length - incomplete.length,
    canGenerate: included.length > 0,
    disabledReason,
  };
}

/** Reports carry their own student; order the PDF pages by student name. */
export function sortReportsByName<R extends { student?: { full_name?: string | null } | null }>(reports: readonly R[]): R[] {
  return [...reports].sort((a, b) => byName(String(a?.student?.full_name ?? ''), String(b?.student?.full_name ?? '')));
}

export function reportHasScores(report: any): boolean {
  return Array.isArray(report?.scores) && report.scores.length > 0;
}

export type FailedReport = { student_id: string; student_name: string; message: string };

export type CollectResult<R> =
  | { status: 'ok'; reports: R[]; noScoresAfterFetch: CompletenessStudentLike[] }
  | { status: 'failed'; failed: FailedReport[] }
  | { status: 'cancelled' };

export type CollectOptions = {
  batchSize?: number;
  onProgress?: (loaded: number, total: number) => void;
  isCancelled?: () => boolean;
};

function errorMessage(error: any): string {
  return String(error?.response?.data?.error ?? error?.message ?? 'The report could not be loaded.');
}

/**
 * Fetch every included student's report. All-or-nothing: any failure means no PDF.
 * A report that comes back with no scores is moved to the "no scores" list rather
 * than printed as an empty card.
 */
export async function collectClassReports<S extends CompletenessStudentLike, R = any>(
  students: readonly S[],
  fetchReport: (student: S) => Promise<R>,
  options: CollectOptions = {},
): Promise<CollectResult<R>> {
  const batchSize = Math.max(1, options.batchSize ?? 5);
  const reports: R[] = [];
  const noScoresAfterFetch: CompletenessStudentLike[] = [];
  const failed: FailedReport[] = [];
  let loaded = 0;
  options.onProgress?.(0, students.length);
  for (let i = 0; i < students.length; i += batchSize) {
    if (options.isCancelled?.()) return { status: 'cancelled' };
    const batch = students.slice(i, i + batchSize);
    const settled = await Promise.allSettled(batch.map(student => fetchReport(student)));
    if (options.isCancelled?.()) return { status: 'cancelled' };
    settled.forEach((result, index) => {
      const student = batch[index];
      if (result.status === 'rejected') {
        failed.push({ student_id: student.student_id, student_name: student.student_name, message: errorMessage(result.reason) });
      } else if (!result.value || typeof result.value !== 'object') {
        failed.push({ student_id: student.student_id, student_name: student.student_name, message: 'The report response was empty.' });
      } else if (!reportHasScores(result.value)) {
        noScoresAfterFetch.push(student);
      } else {
        reports.push(result.value);
      }
    });
    loaded += batch.length;
    options.onProgress?.(loaded, students.length);
  }
  if (failed.length) return { status: 'failed', failed };
  return { status: 'ok', reports: sortReportsByName(reports as any) as R[], noScoresAfterFetch };
}

/** Characters Android/Windows file names cannot hold become "-". */
function fileNamePart(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "<School> <Class> <Term> <Session>.pdf" */
export function classPdfFileName(school: string, className: string, termName: string, session: string): string {
  const base = [school, className, termName, session].map(fileNamePart).filter(Boolean).join(' ');
  return (base || 'Class results') + '.pdf';
}

export function selectionKey(schoolCode: string | null | undefined, className: string, termId: string | number): string {
  return [schoolCode ?? '', className, String(termId)].join('|');
}

/**
 * Each generation run gets a token tied to the selection it started for. Any
 * selection change (or a new run) invalidates older tokens so their results
 * are discarded instead of shown, downloaded or printed.
 */
export function createRunGuard() {
  let counter = 0;
  let current: { id: number; key: string } | null = null;
  return {
    start(key: string) {
      counter += 1;
      current = { id: counter, key };
      return current;
    },
    invalidate() { current = null; },
    isCurrent(token: { id: number; key: string } | null | undefined, key: string): boolean {
      return !!token && !!current && token.id === current.id && token.key === key && current.key === key;
    },
  };
}
