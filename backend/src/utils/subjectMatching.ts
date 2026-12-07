/**
 * Subject-name matching used to resolve spelling / wording mismatches when a
 * teacher adds a subject (e.g. "Maths" vs "Mathematics", "Eng. Language" vs
 * "English Language", "Basic Sci" vs "Basic Science").
 */

const ALIASES: Record<string, string> = {
  maths: 'mathematics', math: 'mathematics', mathematic: 'mathematics',
  eng: 'english', engl: 'english',
  lit: 'literature', literatureinenglish: 'literature',
  bio: 'biology', chem: 'chemistry', phys: 'physics',
  econs: 'economics', econ: 'economics',
  govt: 'government', gov: 'government',
  agric: 'agricultural', agriculture: 'agricultural',
  sci: 'science', bus: 'business', biz: 'business',
  rel: 'religious', crs: 'christian religious studies', irs: 'islamic religious studies',
  civic: 'civic', comp: 'computer', ict: 'information and communication technology',
  fin: 'financial', acct: 'accounting', accounts: 'accounting', acc: 'accounting',
  geo: 'geography', hist: 'history', yor: 'yoruba', fre: 'french', ibo: 'igbo',
  hausa: 'hausa', pe: 'physical education', phe: 'physical and health education',
  home: 'home', econ_: 'economics', hec: 'home economics', tech: 'technology',
  td: 'technical drawing', fnn: 'food and nutrition', cca: 'cultural and creative arts',
  bsc: 'basic science', bt: 'basic technology', pvs: 'prevocational studies',
  nv: 'national values', soc: 'social', studs: 'studies', stud: 'studies',
};

const STOP_WORDS = new Set(['and', 'the', 'of', 'in', 'for', 'a', 'an', 'to']);

export function normaliseSubjectName(raw: string): string {
  const tokens = raw
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .flatMap(t => (ALIASES[t] ?? t).split(' '))
    .filter(t => !STOP_WORDS.has(t));
  return tokens.join(' ');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
    }
  }
  return prev[b.length];
}

/** 0..1 similarity between what a teacher typed and an existing subject name. */
export function subjectSimilarity(typed: string, candidate: string): number {
  const a = normaliseSubjectName(typed);
  const b = normaliseSubjectName(candidate);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const at = a.split(' ');
  const bt = b.split(' ');
  const shared = at.filter(t => bt.includes(t)).length;
  const tokenScore = shared / Math.max(at.length, bt.length);
  const containment = a.includes(b) || b.includes(a) ? 0.85 : 0;
  const edit = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
  // Same number of words and each typed word is an abbreviation/prefix of the matching
  // one ("English Lang" -> "English Language"); never merges "Science" into "Basic Science".
  const prefix = at.length === bt.length && at.every((t, i) => bt[i].startsWith(t) || t.startsWith(bt[i])) ? 0.9 : 0;
  return Math.max(tokenScore, containment, edit, prefix);
}

export interface SubjectSuggestion { id: number; name: string; code: string | null; score: number }

/** Best existing subjects for what was typed, most similar first. */
export function suggestSubjects(
  typed: string,
  subjects: { id: number; name: string; code?: string | null }[],
  limit = 5,
  minScore = 0.5,
): SubjectSuggestion[] {
  return subjects
    .map(s => ({ id: Number(s.id), name: s.name, code: s.code ?? null, score: Number(subjectSimilarity(typed, s.name).toFixed(3)) }))
    .filter(s => s.score >= minScore)
    .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name))
    .slice(0, limit);
}

/** An existing subject that is clearly the same one the teacher meant. */
export function resolveExistingSubject(
  typed: string,
  subjects: { id: number; name: string; code?: string | null }[],
): SubjectSuggestion | null {
  const top = suggestSubjects(typed, subjects, 1, 0.9)[0];
  return top ?? null;
}
