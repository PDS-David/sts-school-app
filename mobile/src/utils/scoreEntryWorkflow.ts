import { toScorePayload } from './scoreDisplay';

export interface ScoreEntryStudent {
  id: string;
  full_name: string;
  class_name: string;
}

export interface SavedScore {
  student_id: string;
  ca1?: number | string | null;
  ca2?: number | string | null;
  exam?: number | string | null;
  teacher_remark?: string | null;
}

export interface ScoreEntryRow {
  student_id: string;
  name: string;
  ca1: string;
  ca2: string;
  exam: string;
  teacher_remark: string;
}

export interface SavedMark {
  ca1: string;
  ca2: string;
  exam: string;
  teacher_remark: string;
}

export interface ScorePayload {
  student_id: string;
  subject_id: number;
  term_id: number;
  ca1: number | null;
  ca2: number | null;
  exam: number | null;
  teacher_remark: string;
}

export function mapSavedScoreRows(
  students: ScoreEntryStudent[],
  scores: SavedScore[],
): { rows: ScoreEntryRow[]; savedMarks: Record<string, SavedMark> } {
  const scoreMap = new Map(scores.map(score => [score.student_id, score]));
  const savedMarks: Record<string, SavedMark> = {};
  for (const score of scores) {
    savedMarks[score.student_id] = {
      ca1: String(score.ca1 ?? ''),
      ca2: String(score.ca2 ?? ''),
      exam: String(score.exam ?? ''),
      teacher_remark: String(score.teacher_remark ?? ''),
    };
  }
  const rows = students.map(student => {
    const score = scoreMap.get(student.id);
    return {
      student_id: student.id,
      name: student.full_name,
      ca1: String(score?.ca1 ?? ''),
      ca2: String(score?.ca2 ?? ''),
      exam: String(score?.exam ?? ''),
      teacher_remark: String(score?.teacher_remark ?? ''),
    };
  });
  return { rows, savedMarks };
}

export function buildChangedScorePayload(
  rows: ScoreEntryRow[],
  savedMarks: Record<string, SavedMark>,
  subjectId: number,
  termId: number,
): ScorePayload[] {
  return rows.filter(row => {
    const saved = savedMarks[row.student_id];
    const hasEnteredValue = row.ca1.trim() !== '' || row.ca2.trim() !== '' ||
      row.exam.trim() !== '' || row.teacher_remark.trim() !== '';
    if (!saved) return hasEnteredValue;
    return (['ca1', 'ca2', 'exam'] as const).some(field => row[field].trim() !== saved[field]) ||
      row.teacher_remark !== saved.teacher_remark;
  }).map(row => ({
    student_id: row.student_id,
    subject_id: subjectId,
    term_id: termId,
    ca1: toScorePayload(row.ca1),
    ca2: toScorePayload(row.ca2),
    exam: toScorePayload(row.exam),
    teacher_remark: row.teacher_remark,
  }));
}

export function applyConfirmedScorePayload(
  current: Record<string, SavedMark>,
  payload: ScorePayload[],
): Record<string, SavedMark> {
  const updated = { ...current };
  for (const score of payload) {
    updated[score.student_id] = {
      ca1: score.ca1 === null ? '' : String(score.ca1),
      ca2: score.ca2 === null ? '' : String(score.ca2),
      exam: score.exam === null ? '' : String(score.exam),
      teacher_remark: score.teacher_remark,
    };
  }
  return updated;
}

/** Promise lifecycle with the same cancellation contract used by screen effects. */
export function startCancellableRequest<T>(
  request: Promise<T>,
  handlers: {
    onSuccess: (value: T) => void;
    onError: (error: unknown) => void;
    onFinally?: () => void;
  },
): () => void {
  let cancelled = false;
  request.then(
    value => { if (!cancelled) handlers.onSuccess(value); },
    error => { if (!cancelled) handlers.onError(error); },
  ).finally(() => { if (!cancelled) handlers.onFinally?.(); });
  return () => { cancelled = true; };
}
