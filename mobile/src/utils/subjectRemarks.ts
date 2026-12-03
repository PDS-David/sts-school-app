import { isServerConfirmedWrite, unconfirmedWriteMessage, UNCONFIRMED_WRITE_TITLE, type WriteResponseLike } from '../offline/writeStatus';

/**
 * Subject-teacher remarks (PUT /scores/remarks). Remarks-only by construction: the request body is
 * built from exactly four fields and can never carry marks (ca1/ca2/exam/grade).
 */
export const MAX_REMARK_LENGTH = 3000;

export interface RemarkRow {
  student_id: string;
  name: string;
  /** Last value the server confirmed (or returned on load). */
  saved: string;
  /** What the teacher has typed. */
  draft: string;
}

export interface RemarkScoreInput {
  student_id: string;
  full_name: string;
  teacher_remark?: string | null;
}

/** Rows come from GET /scores for one class/subject/term: only students with a recorded mark can carry a remark. */
export function buildRemarkRows(scores: RemarkScoreInput[]): RemarkRow[] {
  return scores
    .map(s => ({
      student_id: s.student_id,
      name: s.full_name,
      saved: s.teacher_remark ?? '',
      draft: s.teacher_remark ?? '',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function isRemarkDirty(row: RemarkRow): boolean {
  return row.draft.trim() !== row.saved.trim();
}

export type SaveOutcome =
  | { kind: 'saved'; remark: string }
  | { kind: 'unconfirmed'; title: string; message: string }
  | { kind: 'error'; message: string };

export interface RemarkApi {
  put(url: string, body: unknown): Promise<WriteResponseLike>;
}

export interface SaveRemarkParams {
  student_id: string;
  subject_id: number;
  term_id: number;
  teacher_remark: string;
}

export async function saveSubjectRemark(api: RemarkApi, p: SaveRemarkParams): Promise<SaveOutcome> {
  if (p.teacher_remark.length > MAX_REMARK_LENGTH) {
    return { kind: 'error', message: `A remark can be at most ${MAX_REMARK_LENGTH} characters.` };
  }
  try {
    const response = await api.put('/scores/remarks', {
      student_id: p.student_id,
      subject_id: p.subject_id,
      term_id: p.term_id,
      teacher_remark: p.teacher_remark,
    });
    // Queued/202 is not a confirmed save; the typed remark stays in the field.
    if (!isServerConfirmedWrite(response)) {
      return { kind: 'unconfirmed', title: UNCONFIRMED_WRITE_TITLE, message: unconfirmedWriteMessage('subject remark') };
    }
    const returned = (response.data as { score?: { teacher_remark?: string | null } } | undefined)?.score?.teacher_remark;
    return { kind: 'saved', remark: returned ?? '' };
  } catch (e: any) {
    const serverError = e?.response?.data?.error;
    return { kind: 'error', message: typeof serverError === 'string' && serverError ? serverError : 'Could not save the remark. Check your connection and try again.' };
  }
}

/** Only a server-confirmed save moves `saved`; unconfirmed and failed saves keep the typed draft. */
export function applySaveOutcome(rows: RemarkRow[], studentId: string, outcome: SaveOutcome): RemarkRow[] {
  if (outcome.kind !== 'saved') return rows;
  return rows.map(r => (r.student_id === studentId ? { ...r, saved: outcome.remark, draft: outcome.remark } : r));
}
