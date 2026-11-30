// JSS1 inventory harness. Reuses the repository's own parser + JSS1 resolution
// functions (read-only imports) so every record matches ingestTopics.ts dry-run
// output. Never connects to a database. Usage:
//   node --import tsx jss1_harness.ts <repoBackendDir> <archiveRoot> <outJson>
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [backendDir, root, outJson] = process.argv.slice(2);
const req = createRequire(path.join(backendDir, 'package.json'));
const mod = (p: string) => import(pathToFileURL(path.join(backendDir, 'src/db', p)).href);

const ingest = await mod('ingestTopics.ts');
const jss1 = await mod('jss1CurriculumResolutions.ts');
const mammoth = (await import(pathToFileURL(req.resolve('mammoth')).href)).default;
const WordExtractor = (await import(pathToFileURL(req.resolve('word-extractor')).href)).default;

const { parseTopics, inferSubjectName, inferClassNames, classFolderConflict } = ingest;

function inferTermName(fullPath: string): string | undefined {
  if (/\b(1st|ist|first|alfa|alpha)\b/i.test(fullPath)) return '1st Term';
  if (/\b2nd\b/i.test(fullPath)) return '2nd Term';
  if (/\b3rd\b/i.test(fullPath)) return '3rd Term';
  return undefined;
}
async function extractText(filePath: string): Promise<string> {
  if (/\.(docx|docm)$/i.test(filePath)) return (await mammoth.extractRawText({ path: filePath })).value;
  const doc = await new WordExtractor().extract(filePath);
  return doc.getBody();
}
function walk(dir: string, out: string[] = [], other: string[] = []) {
  for (const e of readdirSync(dir).sort()) {
    if (e.startsWith('~$')) continue;
    const full = path.join(dir, e);
    if (statSync(full).isDirectory()) walk(full, out, other);
    else if (/\.(docx|docm|doc)$/i.test(e)) out.push(full);
    else other.push(full);
  }
  return { out, other };
}
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const ident = (f: string) => path.relative(root, f).split(path.sep).join('/');
const lineOf = (text: string, needle: string) => {
  const i = text.indexOf(needle.slice(0, 80));
  return i < 0 ? null : text.slice(0, i).split('\n').length;
};

const { out: files0, other } = walk(root);
const files = files0.sort((a, b) => (ident(a) < ident(b) ? -1 : ident(a) > ident(b) ? 1 : 0));
const fileRecords: any[] = [];
const rows: any[] = [];
const structural: any[] = [];
const exact = new Map<string, string>();

for (const filePath of files) {
  const id = ident(filePath);
  const base = path.basename(filePath);
  const bytes = readFileSync(filePath);
  const fileHash = sha(bytes);
  const classNames = inferClassNames(filePath);
  const termLabel = inferTermName(filePath);
  const rec: any = { source_identity: id, basename: base, sha256: fileHash, bytes: bytes.length, class: classNames?.join('+') ?? null, term: termLabel ?? null };
  fileRecords.push(rec);
  if (!classNames || !termLabel) { rec.status = 'blocked_unmapped'; continue; }
  const conflict = classFolderConflict(classNames, path.relative(root, path.dirname(filePath)));
  if (conflict) { rec.status = 'blocked_class_folder_conflict'; rec.note = conflict; continue; }
  const raw = await extractText(filePath);
  rec.extracted_chars = raw.length;
  if (jss1.isJss1SourceExcluded(base, termLabel)) {
    rec.status = 'excluded_by_reviewed_jss1_rule';
    // Keep structural (scheme) evidence visible: never silently omitted.
    const subj = inferSubjectName(base);
    parseTopics(raw).forEach((t: any, i: number) => structural.push({
      source_identity: id, term: termLabel, subject: subj.name, seq: i + 1, week_label: t.weekLabel.trim(),
      title: t.title.trim(), body_chars: t.body.length, extracted_text_line: lineOf(raw, t.body),
    }));
    continue;
  }
  let text = jss1.applyJss1SourceTextResolution(base, termLabel, raw);
  const subjectLineMatches = [...text.matchAll(/\bSUBJECT\s*[:;]\s*.+/g)];
  const headerBlock = text.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 4).join(' ');
  const filenameSubject = inferSubjectName(base);
  const knownHeaderSubjects = new Set(subjectLineMatches
    .map(m => inferSubjectName(m[0].replace(/^subject\s*[:;]\s*/i, '')))
    .filter((s: any) => !s.fallback).map((s: any) => s.name));
  let sections: Array<{ subjectName: any; sectionText: string }>;
  if (subjectLineMatches.length === 0) {
    sections = [{ subjectName: filenameSubject.fallback ? inferSubjectName(headerBlock, base) : filenameSubject, sectionText: text }];
  } else if (knownHeaderSubjects.size === 1 && (subjectLineMatches.length > 1 || (!filenameSubject.fallback && [...knownHeaderSubjects][0] === filenameSubject.name))) {
    sections = [{ subjectName: { name: [...knownHeaderSubjects][0], fallback: false }, sectionText: text }];
  } else {
    sections = [];
    const first = subjectLineMatches[0].index!;
    if (first > 40) {
      const lead = text.slice(0, first);
      if (parseTopics(lead).length > 0) {
        const lh = lead.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 4).join(' ');
        sections.push({ subjectName: inferSubjectName(lh, base), sectionText: lead });
      }
    }
    subjectLineMatches.forEach((m, i) => {
      const end = i + 1 < subjectLineMatches.length ? subjectLineMatches[i + 1].index! : text.length;
      sections.push({ subjectName: inferSubjectName(m[0].replace(/^subject\s*[:;]\s*/i, '')), sectionText: text.slice(m.index!, end) });
    });
  }
  sections = sections.map(s => ({ ...s, subjectName: jss1.resolveJss1SubjectName(base, termLabel, s.subjectName) }));
  rec.section_subjects = sections.map(s => s.subjectName.name);
  rec.subject_header_lines = subjectLineMatches.map(m => m[0].trim().slice(0, 120));
  const sig = [...new Set(sections.map(s => s.subjectName.name))].sort();
  const key = JSON.stringify([[...classNames].sort(), termLabel, sig, fileHash]);
  if (exact.has(key)) { rec.status = 'exact_duplicate_ignored'; rec.duplicate_of = exact.get(key); continue; }
  exact.set(key, id);
  rec.status = 'parsed';
  let n = 0;
  for (const s of sections) {
    const parsedAll = parseTopics(s.sectionText);
    parsedAll.forEach((t: any) => {
      const r = jss1.resolveJss1ParsedTopic(base, termLabel, t);
      if (r === null) {
        structural.push({ source_identity: id, term: termLabel, subject: s.subjectName.name, seq: null, week_label: t.weekLabel.trim(), title: t.title.trim(), body_chars: t.body.length, extracted_text_line: lineOf(raw, t.body), dropped_by: 'resolveJss1ParsedTopic' });
        return;
      }
      n++;
      rows.push({ class_name: classNames[0], term_label: termLabel, subject: s.subjectName.name, subject_fallback: s.subjectName.fallback,
        week_label: r.weekLabel.trim(), original_week_label: t.weekLabel.trim(), title: r.title, source_reference: r.body,
        source_file: base, source_identity: id, source_sha256: fileHash, extracted_text_line: lineOf(raw, r.body) });
    });
  }
  rec.rows = n;
}
// Ordering exactly as ingestTopics.ts: one 1-based sequence per class/subject/term bucket.
const next = new Map<string, number>();
for (const r of rows) { const k = JSON.stringify([r.class_name, r.subject, r.term_label]); r.order_index = (next.get(k) ?? 0) + 1; next.set(k, r.order_index); }
writeFileSync(outJson, JSON.stringify({ files: fileRecords, other_files: other.map(ident), rows, structural }, null, 2));
console.log(`files=${files.length} rows=${rows.length} structural=${structural.length} other=${other.length}`);
