/**
 * Proposed RTF → DOCX conversion routes for sources the importer cannot read directly.
 *
 * The importer rejects every `.rtf` (UNSUPPORTED_DOCUMENT). A route remains inactive until ownerApproved is explicitly true.
 * Once approved, an RTF is released from that block ONLY when ALL hold:
 *   1. its sha-256 equals the registered RTF hash (so a different or edited RTF still blocks);
 *   2. the registered converted DOCX sits in the SAME directory under the registered basename;
 *   3. the rows the importer parses from that DOCX equal the registered rows exactly (class, subject, term,
 *      count, week and title), checked after parsing. Any difference blocks the audit.
 * The converted DOCX hash is deliberately not registered: LibreOffice output is not byte-reproducible
 * (zip timestamps). Provenance is anchored on the RTF hash plus the verified week/title rows.
 * Exact-source and JSS 3 only; nothing here is a general parser heuristic.
 */

export interface ApprovedRtfRow { week: number; title: string }

export interface ApprovedRtfConversion {
  id: string;
  rtfSha256: string;
  rtfBasename: string;
  convertedBasename: string;
  className: string;
  subjectName: string;
  termLabel: string;
  rows: readonly ApprovedRtfRow[];
  ownerApproved: boolean;
  approval: string;
  evidence: string;
}

export const APPROVED_RTF_CONVERSIONS: readonly ApprovedRtfConversion[] = [
  {
    id: 'JSS3-MUSIC-ALPHA-T1',
    rtfSha256: '23473ea2d27720667643842a0b5eaf9b1222aa560cce54b75b918eead58ee9e8',
    rtfBasename: 'JSS3 Alpha term music Enote.rtf',
    convertedBasename: 'JSS3 Alpha term music Enote.docx',
    className: 'JSS 3',
    subjectName: 'Music',
    termLabel: '1st Term',
    rows: [
      { week: 1, title: 'REVISION EXERCISE' },
      { week: 2, title: 'CONSTRUCTION OF SCALE A FLAT, D FLAT AND G FLAT' },
      { week: 3, title: 'Minor, Augmented and Diminished interval' },
      { week: 4, title: 'SIMPLE AND COMPOUND TIME' },
      { week: 5, title: 'TERMS AND SIGNS' },
      { week: 6, title: 'LIFE AND WORKS OF FRANZ SCHUBERT AND SAM AKPABOT' },
      { week: 7, title: 'MELODY WRITING' },
      { week: 8, title: 'MUSICAL FORMS' },
    ],
    ownerApproved: false,
    approval: 'PENDING: explicit owner approval of the RTF conversion/import route is required.',
    evidence: 'docs/curriculum/20261129-secondary-audit/music/ (PR #1073): two independent extractions agree 8/8.',
  },
];

const norm = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];

/** "WEEK  TWO" / "Week 2" / "2" → 2; null when not a plain week number. */
export function weekNumber(label: string): number | null {
  const t = norm(label).replace(/^week\s*[:.\-]*\s*/, '');
  if (/^\d+$/.test(t)) return Number(t);
  const i = WORDS.indexOf(t);
  return i >= 0 ? i + 1 : null;
}

export function findApprovedRtfConversion(rtfSha256: string, rtfBasename: string): ApprovedRtfConversion | null {
  return APPROVED_RTF_CONVERSIONS.find(e => e.ownerApproved && e.rtfSha256 === rtfSha256 && e.rtfBasename === rtfBasename) ?? null;
}

export interface ParsedRowLike { className: string; subjectName: string; termLabel: string; weekLabel: string; title: string }

/** Problems found comparing parsed rows from the converted DOCX with the approved rows; empty = verified. */
export function verifyApprovedConversionRows(entry: ApprovedRtfConversion, parsed: readonly ParsedRowLike[]): string[] {
  const problems: string[] = [];
  if (parsed.length !== entry.rows.length) problems.push(`expected ${entry.rows.length} rows, parsed ${parsed.length}`);
  for (const p of parsed) {
    if (p.className !== entry.className || p.subjectName !== entry.subjectName || p.termLabel !== entry.termLabel) {
      problems.push(`row "${p.title}" filed under ${p.className} / ${p.subjectName} / ${p.termLabel}, expected ${entry.className} / ${entry.subjectName} / ${entry.termLabel}`);
    }
  }
  const byWeek = new Map<number, ParsedRowLike[]>();
  for (const p of parsed) {
    const w = weekNumber(p.weekLabel);
    if (w === null) { problems.push(`unreadable week label "${p.weekLabel}"`); continue; }
    byWeek.set(w, [...(byWeek.get(w) ?? []), p]);
  }
  for (const e of entry.rows) {
    const got = byWeek.get(e.week) ?? [];
    if (got.length === 0) problems.push(`week ${e.week} missing (expected "${e.title}")`);
    else if (got.length > 1) problems.push(`week ${e.week} parsed ${got.length} times`);
    else if (norm(got[0].title) !== norm(e.title)) problems.push(`week ${e.week} title "${got[0].title}" differs from approved "${e.title}"`);
  }
  for (const w of byWeek.keys()) if (!entry.rows.some(e => e.week === w)) problems.push(`unexpected week ${w}`);
  return problems;
}
