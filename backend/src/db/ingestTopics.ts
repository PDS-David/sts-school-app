import { buildFromFiles as buildSs1FromFiles } from './ss1/loader.js';
import { registry as ss1SourceRegistry } from './ss1/compiler.js';
export function isRegisteredOtherSs1Source(fileIdentity: string, subjectSlug: string) {
  return ss1SourceRegistry.some(source =>
    source.archive_member === fileIdentity && source.assigned_subject_slug !== subjectSlug);
}
import { writeFileSync as writeSs1Plan } from 'node:fs';
// Ingests the school's curriculum source documents (schemes of work + lesson
// notes) into the `topics` table's evergreen curriculum-ingestion columns
// (term_label/source_reference/order_index/source_file) — see schema.sql's
// "Curriculum ingestion for topics" section for the full design rationale.
// source_reference is grounding/fallback material for Brainee, NEVER shown
// to a student directly as the "lesson" — that distinction lives in the
// POST /learning/topics/:id/complete route (backend/src/routes/learning.ts),
// not in this script.
//
// Deliberately pure-JS (mammoth for .docx/.docm, word-extractor for legacy
// .doc) rather than shelling out to LibreOffice — this needs to run on
// whatever machine actually has the source files, which for this school is
// Da's own Windows PC, not a Linux server. No external binary to install.
//
// Known format quirks this handles (documented at length in
// /areas/sts-curriculum-ai.md from the file-by-file review that preceded
// this script — read that file for the full history if something here
// looks arbitrary):
//   - Nested zips already pre-extracted alongside their own sibling folder
//     (JSS/Basic batches) — this script only reads .doc/.docx/.docm files,
//     so a leftover .zip sitting next to them is simply never opened.
//   - Word lock files (~$...) are ignored. Copy-like filenames (_1, etc.)
//     are parsed and audited; a filename alone never proves duplication.
//   - Unsupported documents (including RTF/PowerPoint) block the audit.
//     Convert/review them deliberately before importing; no new parser here.
//   - Wildly inconsistent filenames — subject is inferred from the
//     document's own "SUBJECT:" header line when present (stronger signal),
//     falling back to filename keywords only when that line is absent. Any
//     mapped subject missing from the DB may be created after audit passes;
//     generic fallback names block import pending review (see below).
//   - Folder-name vs classes.name naming mismatches (e.g. "JSS 1" vs
//     "JSS1", "Basic 1"/"PRY 1"/"Grade 1" vs "Primary 1") — normalized
//     against canonical Primary/JSS/SS naming (renameClassNaming.ts).
//
// KNOWN LIMITATION, on purpose rather than by accident: a JSS/SSS-style
// document's own scheme-of-work table (short one-line-per-week summaries)
// uses the same "WEEK N" marker as the real per-topic lesson content later
// in the same file, so this parser cannot perfectly distinguish "this is
// the table" from "this is the real content" — it ingests both as separate
// topic rows rather than guessing which to drop. Dry-run output reports
// each row's source-text length specifically so a human can spot-check and
// decide whether short rows need filtering before this data is used to
// ground student-facing exercises/assessments. This is a review step, not
// something this script resolves on its own.
//
// Pre-Nursery and Reception map to real classes (see CLASS_PATTERNS below,
// updated 2026-09 once the school confirmed they're real, distinct classes).
//
// Usage:
//   cd backend
//   npx tsx src/db/ingestTopics.ts --root <path> --school-code primary   [--yes]
//   npx tsx src/db/ingestTopics.ts --root <path> --school-code secondary [--yes]
//
// Without --yes, prints a full breakdown (files found/skipped, topics
// parsed per class/subject/term, any subject or class it could NOT map)
// and writes nothing. Blockers return non-zero, including with --yes.
// SS 3 is audit-only, never normal curriculum. Always audit first, same
// convention as resetAcademicData.ts and renameClassNaming.ts.

import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { pathToFileURL } from 'node:url';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { findApprovedRtfConversion, verifyApprovedConversionRows, type ApprovedRtfConversion } from './approvedRtfConversions.js';
// @ts-ignore — word-extractor ships no types
import WordExtractor from 'word-extractor';
import { createHash } from 'node:crypto';
import { isSchemeWorkWeekHeader } from './ss1/topicParserRules.js';
import { assertJss3SupplementCorpus, buildJss3SupplementRows, JSS3_SUPPLEMENTS, supplementBodyHash } from './jss3Supplements.js';
import { applyJss3MathsSlipCorrections } from './jss3MathsSlipCorrections.js';
import { isJss3EquationSource, recoverEquationsInDocx } from './jss3EquationRecovery.js';
import {
  applyPrimarySourceTextResolution,
  isAcknowledgedCrossClassDuplicate,
  isPrimarySourceExcluded,
  resolvePrimaryParsedTopic,
  resolvePrimarySubjectName,
} from './primaryCurriculumResolutions.js';
import {
  applyJss1SourceTextResolution,
  isJss1SourceExcluded,
  resolveJss1ParsedTopic,
  resolveJss1SubjectName,
} from './jss1CurriculumResolutions.js';
import { applyJss2SourceTextResolution, resolveJss2SubjectName } from './jss2CurriculumResolutions.js';
import { applyJss3SourceTextResolution, canonicalJss3Week, resolveJss3ParsedTopic } from './jss3CurriculumResolutions.js';
import {
  assertNoJss3PendingLeak, findJss3PendingLeaks, partitionJss3PendingEntries, pendingEntryKey, unconfirmedJss3PendingEntries,
  type Jss3HeldRecord,
} from './jss3PendingEntries.js';
import {
  applyJss3SecondTermSourceTextResolution,
  resolveJss3SecondTermParsedTopic,
} from './jss3SecondTermResolutions.js';
import { assertPrimary4SupplementCorpus, buildPrimary4SupplementRows, primary4SupplementApprovalIssues, refreshPrimary4PackageRows } from './primary4/primary4Supplements.js';
import {
  JSS3_EXCLUDED_SUBJECTS,
  JSS3_THIRD_TERM_REVIEWED_SOURCES,
  applyJss3ThirdTermSourceTextResolution,
  redistributeJss3ThirdTermTopics,
  type Jss3DuplicateClaim,
  type Jss3ThirdTermRecord,
} from './jss3ThirdTermRedistribution.js';

// ── Class name normalization ──────────────────────────────────────────────
// Longest/most-specific patterns first so "sss 1" doesn't get eaten by a
// looser "ss" check, etc.
//
// Pre-Nursery/Reception decision (2026-09, confirmed directly with Da
// after several rounds of genuinely contradictory answers — worth being
// aware of if this ever needs revisiting): Pre-Nursery, Reception,
// Nursery 1, Nursery 2, KG 1, and KG 2 are SIX fully separate, independent
// classes. None are merged or duplicated with each other.
const CLASS_PATTERNS: Array<[RegExp, string[] | null]> = [
  [/pre[\s_-]*nursery/i, ['Pre-Nursery']],
  [/reception/i, ['Reception']],
  // "nurser[y]?" tolerates the real typo found in this school's own files
  // ("Nurser_1-1.docx" — missing the final 'y'). [\s_-]* tolerates
  // underscore/hyphen filename separators as well as spaces or nothing
  // ("Nursery_2.docx", "Nursery-2", "Nursery2" all match).
  [/nursery?[\s_-]*1\b/i, ['Nursery 1']],
  [/nursery?[\s_-]*2\b/i, ['Nursery 2']],
  [/\bkg[\s_-]*1\b/i, ['KG 1']],
  [/\bkg[\s_-]*2\b/i, ['KG 2']],
  [/\b(primary|basic|pry|grade)[\s_-]*1\b|basic[\s_-]*one\b/i, ['Primary 1']],
  [/\b(primary|basic|pry|grade)[\s_-]*2\b|basic[\s_-]*two\b/i, ['Primary 2']],
  [/\b(primary|basic|pry|grade)[\s_-]*3\b|basic[\s_-]*three\b/i, ['Primary 3']],
  [/\b(primary|basic|pry|grade)[\s_-]*4\b|basic[\s_-]*four\b/i, ['Primary 4']],
  [/\b(primary|basic|pry|grade)[\s_-]*5\b|basic[\s_-]*five\b/i, ['Primary 5']],
  [/\b(primary|basic|pry|grade)[\s_-]*6\b|basic[\s_-]*six\b/i, ['Primary 6']],
  [/\bjss[\s_-]*1\b/i, ['JSS 1']],
  [/\bjss[\s_-]*2\b/i, ['JSS 2']],
  [/\bjss[\s_-]*3\b/i, ['JSS 3']],
  [/\b(sss?)[\s_-]*1\b/i, ['SS 1']],
  [/\b(sss?)[\s_-]*2\b/i, ['SS 2']],
  [/\b(sss?)[\s_-]*3\b/i, ['SS 3']],
];

// Which classes belong to which school_code — mirrors seed.ts's
// PRIMARY_CLASSES/SECONDARY_CLASSES exactly. Used to CATCH cross-tagging:
// --school-code only controls which subjects table a run writes against,
// it does NOT filter which files get walked, so without this check a
// mixed folder (e.g. JSS files sitting alongside Nursery files) run with
// --school-code primary would silently tag JSS 1-3 topics as primary
// school data. Confirmed as a real risk via an actual dry run during
// testing — this check exists because that happened, not hypothetically.
const PRIMARY_CLASS_NAMES = new Set([
  'Pre-Nursery', 'Reception', 'Nursery 1', 'Nursery 2', 'KG 1', 'KG 2',
  'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
]);
const SECONDARY_CLASS_NAMES = new Set(['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3']);

export function inferClassNames(fullPath: string): string[] | undefined {
  // Check the filename itself before the full path. Root cause of a real
  // bug found live: when Pre-Nursery and Reception files sit as siblings
  // in the same parent folder (e.g. a folder named something like "PRE
  // NURSERY AND RECEPTION"), that folder name alone contains "pre nursery"
  // as a substring — and since CLASS_PATTERNS checks 'pre[\s_-]*nursery'
  // before 'reception', matching against the FULL path meant the shared
  // parent folder name won for BOTH files regardless of which file it
  // actually was, because the Reception file's own filename never got a
  // chance to be checked on its own merits. This is exactly why the bug
  // only showed up with both files together (sharing that folder) and not
  // when either was tested in isolation (in a differently-named folder
  // with nothing to falsely match against).
  //
  // The filename is authoritative when it matches anything at all — it's
  // always more specific than any parent folder name. Only fall back to
  // matching the full path (parent folders included) when the filename
  // alone is too generic to resolve on its own (e.g. a bare "2ND TERM.docx"
  // that only makes sense in the context of a ".../JSS 2/2ND TERM/" path).
  const filename = fullPath.split(/[/\\]/).pop() ?? fullPath;
  for (const [re, names] of CLASS_PATTERNS) {
    if (re.test(filename)) return names ?? undefined;
  }
  for (const [re, names] of CLASS_PATTERNS) {
    if (re.test(fullPath)) return names ?? undefined;
  }
  return undefined; // no pattern matched at all
}

// Class named by the FOLDERS inside the audited root disagrees with the class
// named by the FILENAME. inferClassNames() deliberately trusts the filename
// (see its comment), which is how "2nd term grade 3 dig.docx" - a document
// sitting in a Primary 4 folder - was silently filed under Primary 3. Rather
// than flip that priority (it fixes a real Pre-Nursery/Reception case), this
// turns the disagreement into an audit blocker so a person decides.
// `relativeDir` must be the directory relative to the audited --root, so words
// in the root's own location never count. A folder naming several classes
// (e.g. a shared "PRE NURSERY AND RECEPTION" folder) passes whenever the
// file's class is among them; a folder naming no class never conflicts.
export function classFolderConflict(fileClasses: string[] | undefined, relativeDir: string): string | undefined {
  if (!fileClasses) return undefined;
  const folderClasses = new Set<string>();
  for (const [re, names] of CLASS_PATTERNS) {
    if (names && re.test(relativeDir)) for (const n of names) folderClasses.add(n);
  }
  if (folderClasses.size === 0) return undefined;
  if (fileClasses.some(c => folderClasses.has(c))) return undefined;
  return `filename says ${fileClasses.join('+')} but its folder says ${[...folderClasses].join('+')}`;
}

// A document whose bytes match a document filed under a DIFFERENT class is
// either a copy that would put one class's lessons into another, or a pair the
// owner has chosen to keep in both (isAcknowledgedCrossClassDuplicate). Real
// cases: a Primary 3 Home Economics file that was Primary 4's, and an
// Agricultural Science file present, unchanged, in both classes. Within one
// class the existing exact-copy suppression still applies.
export type SourceByteOwner = { identity: string; basename: string; classes: string };
export function crossClassByteDuplicate(
  owners: Map<string, SourceByteOwner>,
  sourceHash: string,
  identity: string,
  basename: string,
  classNames: string[],
): string | undefined {
  const classes = [...classNames].sort().join('+');
  const prior = owners.get(sourceHash);
  if (!prior) {
    owners.set(sourceHash, { identity, basename, classes });
    return undefined;
  }
  if (prior.classes === classes) return undefined;
  if (isAcknowledgedCrossClassDuplicate(prior.basename, basename)) return undefined;
  return `${identity} (${classes}) is byte-identical to ${prior.identity} (${prior.classes})`;
}

// ── Term normalization ────────────────────────────────────────────────────
function inferTermName(fullPath: string): string | undefined {
  if (/\b(1st|ist|first|alfa|alpha)\b/i.test(fullPath)) return '1st Term';
  if (/\b2nd\b/i.test(fullPath)) return '2nd Term';
  if (/\b3rd\b/i.test(fullPath)) return '3rd Term';
  return undefined;
}

// ── Subject normalization ─────────────────────────────────────────────────
// Known mappings may create subjects during an approved import. Generic
// filename/token cleanup is only an audit suggestion and blocks all writes
// until the source or its mapping is deliberately reviewed and resolved.
const SUBJECT_PATTERNS: Array<[RegExp, string]> = [
  [/further\s*math/i, 'Further Mathematics'],
  [/\bmath/i, 'Mathematics'],
  [/bas(?:ic|is)\s*sci/i, 'Basic Science'],
  [/\bsos\b|social\s*stud/i, 'Social Studies'],
  [/yoruba/i, 'Yoruba'],
  [/news\s+and\s+conversation/i, 'News and Conversation'],
  [/practical\s+life/i, 'Practical Life Activity'],
  [/civic/i, 'Civic Education'],
  [/\bp\.?\s*h\.?\s*e\.?\b|physical/i, 'Physical & Health Education'],
  // Agricultural contains the substring "cultural"; classify it first so it cannot be swallowed by CCA.
  [/agric/i, 'Agricultural Science'],
  [/\bcca\b|cultural/i, 'Cultural & Creative Arts'],
  // Keep the approved secondary subjects distinct: Data Processing is not
  // an alias for Computer Studies.
  [/data\s*process/i, 'Data Processing'],
  [/\bict\b|computer/i, 'Computer Studies'],
  [/home\s*eco/i, 'Home Economics'],
  [/literature|\blit\.?\s*in\s*eng/i, 'Literature-in-English'],
  [/english|\beng\.?\s*lang\b/i, 'English Language'],
  [/physics/i, 'Physics'],
  [/chemistry/i, 'Chemistry'],
  [/biology/i, 'Biology'],
  [/economics/i, 'Economics'],
  [/commerce/i, 'Commerce'],
  [/govern|govt/i, 'Government'],
  [/geography/i, 'Geography'],
  [/technical\s*drawing/i, 'Technical Drawing'],
  [/business\s*stud/i, 'Business Studies'],
  [/c\.?\s*r\.?\s*[sk]\b|i\.?\s*r\.?\s*s\b/i, 'CRS/IRS'],
  [/basic\s*tech|\bbst\b|\bb\.?\s*tech\b|basci\s*tech/i, 'Basic Technology'],
  [/french/i, 'French'],
  [/\bmusic\b/i, 'Music'],
  [/book\s*keep/i, 'Bookkeeping'],
  [/financial\s*account/i, 'Financial Accounting'],
  [/catering/i, 'Catering Craft'],
  [/f\s*_?\s*n\b|food.*nutrition/i, 'Food and Nutrition'],
];

// Best-effort cleanup for a token matching none of the patterns above — so
// an auto-created subject at least gets a readable name instead of a raw
// filename fragment. Still surfaced in the dry-run report for review.
function cleanUnmatchedSubjectToken(raw: string): string {
  return raw
    .replace(/\.(docx?|docm|rtf|pptx)$/i, '')
    .replace(/\b(1st|2nd|3rd|ist|iind|iiird|first|second|third)\s*term\b/gi, '')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map(w => (w.length > 3 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toUpperCase()))
    .join(' ');
}

export function inferSubjectName(...candidates: string[]): { name: string; fallback: boolean } {
  for (const candidate of candidates) {
    if (!candidate) continue;
    // Normalize underscore/hyphen separators to spaces before matching —
    // real files use both ("PRY_1_B.tech", "FRENCH-1") and SUBJECT_PATTERNS
    // above is written assuming \s* separators. Fixing it here once is far
    // more maintainable than adding [\s_-]* to every single pattern (which
    // is also easy to forget, as happened with two patterns that looked
    // fixed but weren't — confirmed via direct regex testing against the
    // exact real strings that were still falling through).
    const normalized = candidate.replace(/[_-]+/g, ' ');
    for (const [re, name] of SUBJECT_PATTERNS) {
      if (re.test(normalized)) return { name, fallback: false };
    }
  }
  // None of the candidates matched a known pattern — clean up the LAST
  // candidate (by convention, the filename) as a last resort so the
  // resulting subject name is at least readable, not the raw fragment.
  return { name: cleanUnmatchedSubjectToken(candidates[candidates.length - 1] ?? 'Unknown Subject'), fallback: true };
}

// ── File filtering ─────────────────────────────────────────────────────────
function isIgnorableFile(filename: string): boolean {
  return filename.startsWith('~$'); // Office lock files only, not suspected copies
}

const UNSUPPORTED_DOCUMENT = /\.(rtf|pptx?|pptm|ppsx?|ppsm|potx?|potm|xlsx?|xlsm|xlsb|ods|odt|odp|odg|pdf|txt|csv|pages|key|numbers|dotx?|dotm|ott|otp|epub)$/i;

function walk(dir: string, unsupported: string[], errors: Array<{ file: string; error: string }>, out: string[] = []): string[] {
  // Explicit lexical order avoids filesystem enumeration/locale differences.
  for (const entry of readdirSync(dir).sort()) {
    if (isIgnorableFile(entry)) continue;
    const full = path.join(dir, entry);
    try {
      const st = statSync(full);
      if (st.isDirectory()) walk(full, unsupported, errors, out);
      else if (/\.(docx|docm|doc)$/i.test(entry)) out.push(full);
      else if (/^E- note Jss 2\.pptx$/i.test(entry) && /JSS2 1ST TERM_/i.test(full)) out.push(full);
      else if (UNSUPPORTED_DOCUMENT.test(entry)) unsupported.push(full);
    } catch (e: any) {
      errors.push({ file: full, error: e.message });
    }
  }
  return out;
}

// ── Text extraction ────────────────────────────────────────────────────────
/** Extract slide text from the exact legacy JSS2 Computer Studies PPTX. */
export async function extractPptxText(filePath: string): Promise<string> {
  const archive = await JSZip.loadAsync(readFileSync(filePath));
  const slideNames = Object.keys(archive.files)
    .filter(name => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => Number(a.match(/slide(\d+)/i)?.[1]) - Number(b.match(/slide(\d+)/i)?.[1]));
  const decodeXml = (value: string) => value
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)));
  const slides: string[] = [];
  for (const name of slideNames) {
    const slideNumber = Number(name.match(/slide(\d+)/i)?.[1]);
    const xml = await archive.file(name)!.async('string');
    const paragraphs = xml.split(/<a:p(?:\s[^>]*)?>/).slice(1).map(paragraph =>
      [...paragraph.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
        .map(match => decodeXml(match[1])).join(''),
    ).filter(text => text.trim().length > 0);
    if (paragraphs.length) slides.push(`SLIDE ${slideNumber}\n${paragraphs.join('\n')}`);
  }
  return slides.join('\n\n');
}

async function extractText(filePath: string): Promise<string> {
  if (/\.pptx$/i.test(filePath)) return extractPptxText(filePath);
  if (/\.(docx|docm)$/i.test(filePath)) {
    if (isJss3EquationSource(filePath)) {
      // JSS3 Mathematics only: mammoth drops Word equations, so rewrite them as text runs first (OB-14).
      const { buffer } = await recoverEquationsInDocx(readFileSync(filePath));
      const recovered = (await mammoth.extractRawText({ buffer })).value;
      const term = /1ST TERM/i.test(filePath) ? '1st Term' : '2nd Term';
      return applyJss3MathsSlipCorrections(term, recovered);
    }
    const { value } = await mammoth.extractRawText({ path: filePath });
    return value;
  }
  // legacy .doc
  const extractor = new WordExtractor();
  const doc = await extractor.extract(filePath);
  return doc.getBody();
}

// ── Topic block parsing ────────────────────────────────────────────────────
// Splits on "WEEK N" / "Week N & M" / slash-separated ranges (e.g. 2/3) / "WEEK: One" style markers
// — the one pattern common to all three content shapes found across this
// school's documents (JSS/SSS scheme+prose, Nursery/Reception field-style,
// Basic lesson-plan style). Some Basic-band files spell the week number out
// ("WEEK: One", "WEEK: Two") instead of using a digit — both forms are
// matched. See the file-level comment above for the known scheme-of-work-
// table-vs-real-content limitation this implies.
const WEEK_NUMBER_WORD = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen';
const WEEK_MARKER = new RegExp(
  `^[ \\t]*week\\s*[:.\\-]*\\s*((?:\\d+(?:\\s*(?:&|and|,|-|/)\\s*\\d+)?)|(?:${WEEK_NUMBER_WORD})(?:\\s*(?:&|and|,|-|/)\\s*(?:${WEEK_NUMBER_WORD}))?)`,
  'gim',
);

export interface ParsedTopic {
  weekLabel: string;
  title: string;
  body: string;
}

// Some files (confirmed real case: this school's Yoruba-language files)
// flatten what was originally a table into plain text where the week
// number appears completely alone on its own line — e.g. "OSE" (Yoruba for
// "WEEK") followed by a blank line, then just "1", then the week's content.
// No "week"/spelled-out-number text appears anywhere, so WEEK_MARKER above
// can't match. This catches that shape specifically: a standalone line
// containing ONLY a number 1-20 (optionally a range like "1&2"), and
// nothing else on that line.
const BARE_NUMBER_LINE = /^[ \t]*(\d{1,2}(?:\s*(?:&|and|,|-|\/)\s*\d{1,2})?)[ \t]*$/gim;

export function parseTopics(text: string): ParsedTopic[] {
  const rawMatches = [...text.matchAll(WEEK_MARKER)].filter(m => !isSchemeWorkWeekHeader(text, m.index!, m[0]));
  // Some valid lesson notes repeat the same marker back-to-back (for
  // example "WEEK 6" immediately followed by "Week: Six"). Collapse only
  // equivalent adjacent markers with no intervening content. Different
  // adjacent weeks are retained so a genuinely empty week remains visible
  // to the audit instead of being silently hidden.
  const weekWordNumber: Record<string, string> = {
    one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
    seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11',
    twelve: '12', thirteen: '13',
  };
  const canonicalWeek = (m: RegExpMatchArray) => m[1].toLowerCase()
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen)\b/g, w => weekWordNumber[w])
    .replace(/\band\b/g, '&')
    .replace(/\s+/g, '');
  const matches = rawMatches.filter((m, i) => {
    if (i + 1 >= rawMatches.length) return true;
    const next = rawMatches[i + 1];
    const between = text.slice(m.index! + m[0].length, next.index!).trim();
    return between.length > 0 || canonicalWeek(m) !== canonicalWeek(next);
  });
  if (matches.length > 0) {
    const topics: ParsedTopic[] = [];
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index!;
      const end = i + 1 < matches.length ? matches[i + 1].index! : text.length;
      const block = text.slice(start, end).trim();
      const weekLabel = matches[i][0].trim();

      // Prefer an explicit TOPIC field when present. Real Primary sources use
      // several separators (TOPIC:, TOPIC;, TOPIC-, TOPIC—), so accepting only
      // ':' and ';' turned valid lesson plans into one-character/metadata titles.
      const topicLineMatch = block.match(/^\s*topics?\s*(?:[:;\-–—]+\s*)?(.+)$/im);
      let title: string;
      if (topicLineMatch) {
        title = topicLineMatch[1].trim();
      } else {
        const afterMarker = block.slice(weekLabel.length).trim();
        const metadataLine = /^(?:class|subject|date|duration|term|week|behaviou?ral objectives?|performance objectives?|instructional materials?|reference materials?|previous knowledge|evaluation|content)\s*[:;\-–—]?/i;
        // Some real Primary lesson notes use WEEK -> lesson heading without a
        // TOPIC: label. Accept only a credible heading: skip metadata, bare
        // page/sequence numbers and punctuation fragments, and require at
        // least two letters/numbers. This remains deliberately conservative;
        // an actually empty week stays "(untitled)" and blocks the audit.
        const firstLine = afterMarker
          .split('\n')
          .map(l => l.trim())
          .find(l => {
            if (!l || metadataLine.test(l) || /^\d{1,3}$/.test(l)) return false;
            const signal = l.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
            return signal.length > 1;
          });
        title = (firstLine ?? '(untitled)').slice(0, 200);
      }

      topics.push({ weekLabel, title, body: block });
    }
    return topics;
  }

  // Fallback: bare-number-line week markers (see BARE_NUMBER_LINE above).
  // Require at least 2 matches — a single bare number anywhere in a file
  // (e.g. a page number, a stray count) is not enough evidence this file
  // actually uses this structure, and treating it as one would produce a
  // single giant "topic" covering the whole document.
  const bareMatches = [...text.matchAll(BARE_NUMBER_LINE)];
  if (bareMatches.length >= 2) {
    const topics: ParsedTopic[] = [];
    for (let i = 0; i < bareMatches.length; i++) {
      const start = bareMatches[i].index!;
      const end = i + 1 < bareMatches.length ? bareMatches[i + 1].index! : text.length;
      const block = text.slice(start, end).trim();
      const weekLabel = `Week ${bareMatches[i][1].trim()}`;
      const afterMarker = block.slice(bareMatches[i][0].trim().length).trim();
      const firstLine = afterMarker.split('\n').map(l => l.trim()).find(l => l.length > 0);
      topics.push({ weekLabel, title: (firstLine ?? '(untitled)').slice(0, 200), body: block });
    }
    return topics;
  }

  // Neither structure found — deliberately give up rather than guess.
  // An earlier version of this script fell back to "treat every non-empty
  // line as its own topic", which sounded reasonable but produced 500-1300+
  // garbage single-line rows per file once tested against real files (this
  // school's documents wrap far more aggressively than expected). Flooding
  // `topics` with fragments would actively hurt the feature this data feeds
  // (Brainee-grounded lessons/exercises) — reported as a skip instead, for
  // manual review, same as any other unparseable file.
  return [];
}

// ── Main ─────────────────────────────────────────────────────────────────
interface Row {
  filePath: string; className: string; termLabel: string; subjectName: string;
  weekLabel: string; orderIndex: number; title: string; sourceReference: string;
  preserveOrderIndex?: true;
}

function parseArgs(argv: string[]) {
  const yes = argv.includes('--yes');
  const primary4Supplements = argv.includes('--primary4-supplements');
  const rootIdx = argv.indexOf('--root');
  const scIdx = argv.indexOf('--school-code');
  const termIdx = argv.indexOf('--default-term');
  const subjectIdx = argv.indexOf('--ss1-subject-slug');
  const jsonReportIdx = argv.indexOf('--json-report');
  const root = rootIdx >= 0 ? argv[rootIdx + 1] : undefined;
  const schoolCode = scIdx >= 0 ? argv[scIdx + 1] : undefined;
  const defaultTerm = termIdx >= 0 ? argv[termIdx + 1] : undefined;
  const ss1SubjectSlug = subjectIdx >= 0 ? argv[subjectIdx + 1] : undefined;
  const jsonReportPath = jsonReportIdx >= 0 ? argv[jsonReportIdx + 1] : undefined;
  return { root, schoolCode, yes, defaultTerm, ss1SubjectSlug, primary4Supplements, jsonReportPath };
}

async function main() {
  const { root, schoolCode, yes, defaultTerm, ss1SubjectSlug, primary4Supplements, jsonReportPath } = parseArgs(process.argv.slice(2));
  if (!root || !schoolCode || !['primary', 'secondary'].includes(schoolCode)) {
    console.log(`Usage:
  npx tsx src/db/ingestTopics.ts --root <path> --school-code primary|secondary [--default-term "1st Term"] [--ss1-reviewed --ss1-plan <output> [--ss1-subject-slug <slug>]] [--jss3-supplements] [--primary4-supplements] [--yes]

--default-term is used ONLY for files whose path gives no term clue at all
(e.g. a standalone file not organized into a "1st/2nd/3rd Term" folder) —
it never overrides a term the path actually states. Use this when you
independently know what term a batch of files belongs to (e.g. from prior
correspondence/documentation), not as a guess.

Always run once WITHOUT --yes first to see the full breakdown.`);
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes('--json-report') && (!jsonReportPath || jsonReportPath.startsWith('--'))) {
    throw new Error('--json-report requires a new output filename');
  }
  if (jsonReportPath && yes) {
    throw new Error('--json-report is a dry-run audit output and cannot be combined with --yes');
  }
  if (process.argv.includes('--default-term') && !['1st Term', '2nd Term', '3rd Term'].includes(defaultTerm ?? '')) {
    console.log(`--default-term must be exactly "1st Term", "2nd Term", or "3rd Term" (got "${defaultTerm}").`);
    process.exitCode = 1;
    return;
  }

  const ss1Reviewed = process.argv.includes('--ss1-reviewed');
  const ss1PlanIndex = process.argv.indexOf('--ss1-plan');
  const ss1PlanPath = ss1PlanIndex >= 0 ? process.argv[ss1PlanIndex + 1] : undefined;
  if (ss1PlanIndex >= 0 && (!ss1Reviewed || !ss1PlanPath || ss1PlanPath.startsWith('--'))) throw new Error('--ss1-plan requires --ss1-reviewed and a new output filename');
  if (ss1SubjectSlug && (!ss1Reviewed || !/^[a-z0-9-]+$/.test(ss1SubjectSlug))) throw new Error('--ss1-subject-slug requires --ss1-reviewed and a valid package slug');
  if (ss1Reviewed && schoolCode !== 'secondary') throw new Error('SS1 reviewed packages require --school-code secondary.');
  if (primary4Supplements && schoolCode !== 'primary') throw new Error('--primary4-supplements requires --school-code primary.');
  if (ss1Reviewed && yes && !ss1PlanPath) throw new Error('SS1 reviewed import requires --ss1-plan <new-output-file> so the exact release plan is preserved before database writes.');

  const unsupported: string[] = [];
  const errors: Array<{ file: string; error: string }> = [];
  const allFiles = walk(root, unsupported, errors);
  // Sort the complete relative identities; recursion alone is not sufficient.
  const sourceIdentity = (file: string) => path.relative(root, file).split(path.sep).join('/');
  allFiles.sort((a, b) => sourceIdentity(a) < sourceIdentity(b) ? -1 : sourceIdentity(a) > sourceIdentity(b) ? 1 : 0);
  // Owner-approved RTF routes (approvedRtfConversions.ts): an RTF is released from the unsupported block only if its
  // hash is registered AND its registered converted DOCX sits beside it. Rows are verified after parsing.
  const approvedRtf: Array<{ rtf: string; converted: string; entry: ApprovedRtfConversion }> = [];
  for (let i = unsupported.length - 1; i >= 0; i--) {
    const file = unsupported[i];
    if (!/\.rtf$/i.test(file)) continue;
    let entry: ApprovedRtfConversion | null = null;
    try { entry = findApprovedRtfConversion(createHash('sha256').update(readFileSync(file)).digest('hex'), path.basename(file)); } catch { entry = null; }
    if (!entry) continue;
    const converted = allFiles.find(f => path.dirname(f) === path.dirname(file) && path.basename(f) === entry!.convertedBasename);
    if (!converted) continue;
    unsupported.splice(i, 1);
    approvedRtf.push({ rtf: file, converted, entry });
  }
  console.log(`Found ${allFiles.length} candidate file(s) under ${root}.\n`);

  const rows: Row[] = [];
  const jss3SupplementSources: Array<{termLabel: string; basename: string}> = [];
  // JSS3 scheme-only entries the manifest marks "do not import" (1F-R3): reported, never added to `rows`.
  const jss3PendingHeld: Array<Jss3HeldRecord & { source: string }> = [];
  const jss3PendingHeldKeys = new Set<string>();
  const jss3PendingFilesSeen = new Set<string>();
  const unmappedClass: Set<string> = new Set();
  const missingTerm: Set<string> = new Set();
  const fallbackSubjects: Set<string> = new Set();
  const wrongSchoolCode: Set<string> = new Set();
  const classFolderConflicts: Set<string> = new Set();
  const crossClassDuplicates: Set<string> = new Set();
  const sourceByteOwners = new Map<string, SourceByteOwner>();
  const subjectConflicts: Set<string> = new Set();
  const suspiciousTopics: Set<string> = new Set();
  const noWeekMarkers: string[] = [];
  const parsedFiles: Set<string> = new Set();
  const sourceExclusions: Array<{ file: string; replacement: string; reason: string }> = [];
  // Exact byte copies in the same class/term are source-package duplication,
  // not separate curriculum. Keep the lexically first file (allFiles is
  // deterministically sorted), report the later copy, and never parse it.
  // Near-copies remain fully audited; filenames such as "_1" are not evidence.
  const exactSourceHashes = new Map<string, string>();
  const exactDuplicateFiles: Array<{ duplicate: string; canonical: string }> = [];
  // JSS3 Third Term is BECE preparation only: every Third-Term source topic is
  // redistributed into 1st/2nd Term (or proven an exact duplicate) before it can
  // become a row. See jss3ThirdTermRedistribution.ts.
  const jss3ThirdTermClaims: Array<Jss3DuplicateClaim & { source: string }> = [];
  const jss3ThirdTermRecords: Jss3ThirdTermRecord[] = [];
  const jss3ThirdTermFilesSeen = new Set<string>();

  const ss1Owned = new Set<string>();
  if (ss1Reviewed) {
    const { plan, owned } = await buildSs1FromFiles(root, allFiles, extractText, parseTopics, ss1SubjectSlug);
    for (const file of owned) ss1Owned.add(file);
    // A partial plan is evidence only, never an executable row collection.
    if (ss1PlanPath) writeSs1Plan(ss1PlanPath, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(`SS1 reviewed packages: ${plan.ready ? (yes ? 'READY FOR IMPORT' : 'READY FOR IMPORT DRY-RUN') : 'BLOCKED/PENDING'}; candidate rows ${plan.rows.length}`);
    for (const blocker of plan.blockers) errors.push({ file: 'SS1 packages', error: blocker });
    if (plan.ready) { rows.push(...plan.rows); for (const file of owned) parsedFiles.add(sourceIdentity(file)); }
  }

  for (const filePath of allFiles) {
    if (ss1Owned.has(path.resolve(filePath))) continue;
    if (ss1Reviewed && ss1SubjectSlug && !inferClassNames(filePath)?.includes('SS 1')) {
      continue; // A subject-scoped SS1 import never imports Primary/JSS or unrelated documents from the archive.
    }
    if (inferClassNames(filePath)?.includes('SS 1')) {
      if (ss1Reviewed && ss1SubjectSlug && isRegisteredOtherSs1Source(sourceIdentity(filePath), ss1SubjectSlug)) {
        continue; // Subject-scoped reviewed import intentionally excludes other registered SS1 subjects.
      }
      if (ss1Reviewed) { errors.push({ file: sourceIdentity(filePath), error: 'SS1 source not matched to authoritative staging manifest' }); continue; }
      if (yes) throw new Error('SS1 generic import cannot write: use reviewed packages and their verified release plan');
    }

    const archiveRelativePath = path.relative(root, filePath).split(path.sep).join('/');
    const isKnownCorruptJss2Math = schoolCode === 'secondary'
      && archiveRelativePath.endsWith('JSS 2/JSS2 1ST TERM_/ 2 MATHEMATICS.docx')
      && statSync(filePath).size === 162;
    if (schoolCode === 'secondary' && /MATHEMATICS/i.test(filePath)) {
      console.log('[JSS2-MATH-EXCLUSION] path=' + JSON.stringify(archiveRelativePath) +
        ' bytes=' + statSync(filePath).size + ' exactMatch=' + isKnownCorruptJss2Math);
    }
    if (isKnownCorruptJss2Math) {
      const sibling = path.join(path.dirname(filePath), 'JSS 2 MATHEMATICS.docx');
      console.log('[JSS2-MATH-EXCLUSION] sibling=' + JSON.stringify(path.basename(sibling)) +
        ' exists=' + existsSync(sibling));
      if (existsSync(sibling)) {
        try {
          const siblingRawText = await extractText(sibling);
          const siblingText = applyJss2SourceTextResolution(path.basename(sibling), inferTermName(sibling) ?? '1st Term', siblingRawText);
          const siblingTopics = parseTopics(siblingText);
          console.log('[JSS2-MATH-EXCLUSION] siblingTopics=' + siblingTopics.length +
            ' first=' + JSON.stringify(siblingTopics[0]?.weekLabel) +
            ' last=' + JSON.stringify(siblingTopics.at(-1)?.weekLabel));
          if (
            siblingTopics.length === 9
            && /^week\s*1\s*&\s*2$/i.test(siblingTopics[0].weekLabel)
            && /^week\s*10$/i.test(siblingTopics.at(-1)!.weekLabel)
          ) {
            sourceExclusions.push({
              file: sourceIdentity(filePath),
              replacement: sourceIdentity(sibling),
              reason: '162-byte corrupt DOCX is unreadable; the valid sibling is independently parsed as the complete available first-term sequence (Weeks 1&2 through 10). No replacement text was created.',
            });
            continue;
          }
        } catch {
          // Fail closed below: if the sibling cannot be independently read and parsed, keep the corrupt source as a blocker.
        }
      }
    }

    try {
      const classNames = inferClassNames(filePath);
      const termLabel = inferTermName(filePath) ?? defaultTerm;
      if (classNames === undefined) unmappedClass.add(sourceIdentity(filePath));
      if (!termLabel) missingTerm.add(sourceIdentity(filePath));
      if (classNames === undefined || !termLabel) continue;
      const classConflict = classFolderConflict(classNames, path.relative(root, path.dirname(filePath)));
      if (classConflict) {
        classFolderConflicts.add(`${sourceIdentity(filePath)} — ${classConflict}`);
        continue;
      }
      // Guard against a mixed folder (e.g. JSS files sitting alongside
      // Nursery files) silently tagging content under the wrong school —
      // --school-code only controls which subjects table this run writes
      // against, it does not filter which files get walked. See the
      // PRIMARY_CLASS_NAMES/SECONDARY_CLASS_NAMES comment above.
      // classNames is an array for forward compatibility, but every class
      // (including Pre-Nursery/Reception — confirmed as their own fully
      // separate classes, not shared with anything) currently resolves to
      // exactly one entry; only the classes that actually belong to this
      // school-code are kept, and if that empties the list, skip the file.
      const expectedSet = schoolCode === 'primary' ? PRIMARY_CLASS_NAMES : SECONDARY_CLASS_NAMES;
      const validClassNames = classNames.filter(c => expectedSet.has(c));
      if (validClassNames.length === 0) {
        wrongSchoolCode.add(`${classNames.join('+')} — ${path.relative(root, filePath)}`);
        continue;
      }

      if (validClassNames.includes('JSS 3')) jss3SupplementSources.push({termLabel, basename: path.basename(filePath)});

      if (schoolCode === 'primary' && isPrimarySourceExcluded(path.basename(filePath), sourceIdentity(filePath))) {
        console.log(`  verified Primary source excluded: ${sourceIdentity(filePath)}`);
        continue;
      }

      if (
        schoolCode === 'secondary'
        && validClassNames.includes('JSS 1')
        && isJss1SourceExcluded(path.basename(filePath), termLabel)
      ) {
        console.log(`  verified JSS1 source excluded from topic rows: ${sourceIdentity(filePath)}`);
        continue;
      }

      const bytes = readFileSync(filePath);
      const sourceHash = createHash('sha256').update(bytes).digest('hex');
      const crossClassDuplicate = crossClassByteDuplicate(
        sourceByteOwners, sourceHash, sourceIdentity(filePath), path.basename(filePath), validClassNames,
      );
      if (crossClassDuplicate) crossClassDuplicates.add(crossClassDuplicate);

      let text = await extractText(filePath);
      if (schoolCode === 'primary') {
        text = applyPrimarySourceTextResolution(path.basename(filePath), text, sourceHash);
      } else if (validClassNames.includes('JSS 1')) {
        text = applyJss1SourceTextResolution(path.basename(filePath), termLabel, text);
      } else if (validClassNames.includes('JSS 2')) {
        text = applyJss2SourceTextResolution(path.basename(filePath), termLabel, text);
      } else if (validClassNames.includes('JSS 3')) {
        text = applyJss3SourceTextResolution(path.basename(filePath), termLabel, text);
        text = applyJss3SecondTermSourceTextResolution(path.basename(filePath), termLabel, text);
      }
      // JSS3 Third Term: BECE preparation only. Exact-source rules keyed on '3rd Term/<file>';
      // kept outside the First/Second-Term branch so those wiring pins stay byte-identical.
      if (validClassNames.includes('JSS 3')) {
        text = applyJss3ThirdTermSourceTextResolution(path.basename(filePath), termLabel, text);
      }

      // Some files (confirmed real case: Nursery/Reception-style documents)
      // merge multiple subjects into ONE file, each restarting its own
      // "SUBJECT:" header and its own week/topic sequence (e.g. Mathematics
      // weeks 1-13, then a fresh "SUBJECT: ENGLISH LANGUAGE" header and
      // ANOTHER weeks 1-13). Splitting at every "SUBJECT:" line and parsing
      // each section independently is required here — treating the whole
      // file as one subject was tested and produced one inflated,
      // multi-subject-merged topic list under a single wrong subject name.
      // Case-SENSITIVE, uppercase-only match — NOT anchored to line start
      // (tried that first; it broke a real header that had no clean blank
      // line before it, due to messy source formatting). The actual
      // reliable signal, confirmed across every real file examined: a
      // genuine document header is always written "SUBJECT:" in caps,
      // while the one false positive found (an English grammar lesson's
      // prose — "...in front of the subject: 'Yes/No' Questions") used
      // natural lowercase "subject" mid-sentence. Matching only the
      // all-caps form catches every real header seen and excludes that
      // false positive without needing line-position heuristics at all.
      const subjectLineRe = /\bSUBJECT\s*[:;]\s*.+/g;
      const subjectLineMatches = [...text.matchAll(subjectLineRe)];
      const headerBlock = text.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 4).join(' ');

      // A filename can carry a strong, known subject signal too. For a
      // genuinely single-subject document, silently preferring a conflicting
      // SUBJECT: header is unsafe: a real Primary Agriculture file was
      // observed being classified as CCA this way. Multi-subject documents
      // are deliberately exempt because their filename cannot describe every
      // section. Unknown/generic filenames remain governed by the existing
      // header-first/fallback rules.
      // Repeated SUBJECT: headers do not necessarily mean a multi-subject
      // document. Some real single-subject Primary files repeat the same
      // (wrong) header throughout the document. Commit 4 only checked files
      // with exactly one SUBJECT: occurrence, so those files escaped the
      // filename/header conflict guard. Collapse the headers to their unique
      // known subject names first: one unique header subject still describes
      // a single-subject file even when the header appears many times.
      //
      // If two or more distinct known header subjects are present, retain the
      // existing multi-subject behaviour: the filename cannot safely override
      // or contradict each section. Fallback/unknown header tokens likewise
      // remain for the existing fallback audit to review.
      const filenameSubject = inferSubjectName(path.basename(filePath));
      const knownHeaderSubjects = new Set(
        subjectLineMatches
          .map(m => inferSubjectName(m[0].replace(/^subject\s*[:;]\s*/i, '')))
          .filter(subject => !subject.fallback)
          .map(subject => subject.name),
      );
      if (!filenameSubject.fallback && knownHeaderSubjects.size === 1) {
        const [headerSubjectName] = [...knownHeaderSubjects];
        if (headerSubjectName !== filenameSubject.name) {
          subjectConflicts.add(
            `${sourceIdentity(filePath)} / ${validClassNames.join('+')} / ${termLabel}: filename → ${filenameSubject.name}; repeated/single SUBJECT header → ${headerSubjectName}`,
          );
        }
      }

      type Section = { subjectName: ReturnType<typeof inferSubjectName>; sectionText: string };
      let sections: Section[];
      if (subjectLineMatches.length === 0) {
        // No explicit SUBJECT field: a known filename subject is the strongest
        // available signal. This prevents incidental words in a document's
        // opening lines from stealing classification from filenames such as
        // "PRY 4 ... AGRIC.docx" and "PRY 5 AGRIC ...docx". Only fall back to
        // the header block when the filename itself is genuinely unrecognized.
        const subjectName = filenameSubject.fallback
          ? inferSubjectName(headerBlock, path.basename(filePath))
          : filenameSubject;
        sections = [{ subjectName, sectionText: text }];
      } else if (knownHeaderSubjects.size === 1 && (
        subjectLineMatches.length > 1
        || (!filenameSubject.fallback && [...knownHeaderSubjects][0] === filenameSubject.name)
      )) {
        // Repeated identical SUBJECT headers are a lesson-plan layout, not a
        // multi-subject document. Likewise, one explicit SUBJECT header that
        // agrees with a known filename subject describes a single-subject
        // document: splitting its preamble from its lesson body can manufacture
        // an extra empty/partial section. Keep either proven single-subject
        // shape whole. A lone header with an unknown/conflicting filename still
        // follows the leading-section logic below, preserving mixed Reception
        // documents and the subject-conflict guard.
        const [headerSubjectName] = [...knownHeaderSubjects];
        sections = [{ subjectName: { name: headerSubjectName, fallback: false }, sectionText: text }];
      } else {
        sections = [];
        // Confirmed real case (Reception_class-5.doc): a file can have
        // meaningful content BEFORE its first "SUBJECT:" line at all — an
        // unlabeled leading section (e.g. the header itself states "NEWS
        // AND CONVERSATION" with no "SUBJECT:" prefix), followed later by
        // an explicitly-labeled section ("SUBJECT: PRACTICAL LIFE
        // ACTIVITY"). Only checking "2+ matches" missed this: a single
        // match still needs its LEADING text split out as its own section
        // if that leading text is substantial, rather than being silently
        // absorbed into whatever the first explicit SUBJECT: line says.
        const firstMatchStart = subjectLineMatches[0].index!;
        if (firstMatchStart > 40) {
          const leadingText = text.slice(0, firstMatchStart);
          // A long document title/preamble before the first SUBJECT: header
          // is not a curriculum section merely because it exceeds the old
          // 40-character heuristic. Preserve genuine unlabeled leading
          // sections (e.g. Reception) only when they contain parseable topic
          // rows; otherwise the real SUBJECT: section below owns the file.
          if (parseTopics(leadingText).length > 0) {
            const leadingHeaderBlock = leadingText.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 4).join(' ');
            sections.push({
              subjectName: inferSubjectName(leadingHeaderBlock, path.basename(filePath)),
              sectionText: leadingText,
            });
          }
        }
        subjectLineMatches.forEach((m, i) => {
          const start = m.index!;
          const end = i + 1 < subjectLineMatches.length ? subjectLineMatches[i + 1].index! : text.length;
          const sectionText = text.slice(start, end);
          const subjectName = inferSubjectName(m[0].replace(/^subject\s*[:;]\s*/i, ''));
          sections.push({ subjectName, sectionText });
        });
      }

      if (schoolCode === 'primary') {
        sections = sections.map(section => ({
          ...section,
          subjectName: resolvePrimarySubjectName(path.basename(filePath), termLabel, section.subjectName),
        }));
      }

      if (validClassNames.includes('JSS 1')) {
        sections = sections.map(section => ({
          ...section,
          subjectName: resolveJss1SubjectName(
            path.basename(filePath),
            termLabel,
            section.subjectName,
          ),
        }));
      }

      if (validClassNames.includes('JSS 2')) {
        sections = sections.map(section => ({
          ...section,
          subjectName: resolveJss2SubjectName(path.basename(filePath), termLabel, section.subjectName),
        }));
      }

      // Exact-copy suppression is deliberately subject-aware. Commit 10 keyed
      // only class + term + bytes, which could hide a byte-identical file that
      // had been misfiled under a different subject. Resolve the document's
      // actual section subject(s) first; only an identical subject signature
      // may be treated as redundant.
      const resolvedSubjectSignature = [...new Set(sections.map(s => s.subjectName.name))].sort();
      const sourceHashKey = JSON.stringify([
        [...validClassNames].sort(), termLabel, resolvedSubjectSignature, sourceHash,
      ]);
      const canonicalSource = exactSourceHashes.get(sourceHashKey);
      if (canonicalSource) {
        exactDuplicateFiles.push({
          duplicate: sourceIdentity(filePath),
          canonical: canonicalSource,
        });
        continue;
      }
      exactSourceHashes.set(sourceHashKey, sourceIdentity(filePath));

      let anyParsed = false;
      for (const className of validClassNames) {
        for (const section of sections) {
          if (section.subjectName.fallback) {
            fallbackSubjects.add(`${sourceIdentity(filePath)} / ${className} / ${termLabel} → ${section.subjectName.name}`);
          }
          const parsedAll = parseTopics(section.sectionText)
            .map(topic => schoolCode === 'primary'
              ? resolvePrimaryParsedTopic(path.basename(filePath), topic)
              : className === 'JSS 1'
                ? resolveJss1ParsedTopic(path.basename(filePath), termLabel, topic)
                : className === 'JSS 3'
                  ? resolveJss3ParsedTopic(path.basename(filePath), termLabel, topic)
                  : topic)
            .map(topic => className === 'JSS 3'
              ? resolveJss3SecondTermParsedTopic(path.basename(filePath), termLabel, topic)
              : topic)
            .filter((topic): topic is ParsedTopic => topic !== null);
          let parsed: Array<ParsedTopic & { destinationTerm?: string }> = parsedAll;
          if (className === 'JSS 3' && termLabel === '3rd Term' && parsedAll.length > 0) {
            jss3ThirdTermFilesSeen.add(path.basename(filePath));
            const redistribution = redistributeJss3ThirdTermTopics(
              path.basename(filePath), termLabel, section.subjectName.name, parsedAll,
            );
            parsed = redistribution.kept;
            jss3ThirdTermClaims.push(...redistribution.claims.map(c => ({ ...c, source: sourceIdentity(filePath) })));
            jss3ThirdTermRecords.push(...redistribution.records);
          }
          if (className === 'JSS 3') {
            // Identity-based hold (class/subject/original term/file/week/title) applied before rows are built.
            jss3PendingFilesSeen.add(`${termLabel}/${path.basename(filePath)}`);
            const split = partitionJss3PendingEntries(className, termLabel, path.basename(filePath), section.subjectName.name, parsed);
            parsed = split.kept;
            for (const h of split.held) {
              const { topic: _topic, ...record } = h;
              jss3PendingHeld.push({ ...record, source: sourceIdentity(filePath) });
              jss3PendingHeldKeys.add(pendingEntryKey(h.entry));
            }
          }
          if (parsedAll.length === 0) {
            noWeekMarkers.push(`${sourceIdentity(filePath)} / ${section.subjectName.name} (no parseable week/topic structure)`);
          } else {
            // Report isolated empty weeks precisely instead of labelling an
            // otherwise valid document as wholly unparseable. They remain
            // hard blockers: nothing is silently discarded or imported.
            for (const t of parsedAll.filter(topic => topic.title === '(untitled)')) {
              noWeekMarkers.push(
                `${sourceIdentity(filePath)} / ${section.subjectName.name} / ${t.weekLabel} (week found but topic/title missing)`,
              );
            }
          }
          parsed.forEach((t, i) => {
            anyParsed = true;
            // A one-character/alphanumeric-fragment title is not credible
            // curriculum content. Keep the row visible in the dry-run order,
            // but block import so a human can review the source/parser rather
            // than allowing malformed titles such as the observed "O".
            const titleSignal = t.title.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
            if (titleSignal.length <= 1) {
              suspiciousTopics.add(
                `${sourceIdentity(filePath)} / ${className} / ${section.subjectName.name} / ${termLabel} / ${t.weekLabel} → "${t.title}"`,
              );
            }
            rows.push({
              filePath, className, termLabel: t.destinationTerm ?? termLabel, subjectName: section.subjectName.name,
              weekLabel: t.weekLabel, orderIndex: i, title: t.title, sourceReference: t.body,
            });
          });
        }
      }
      if (anyParsed) parsedFiles.add(filePath);
    } catch (e: any) {
      errors.push({ file: path.relative(root, filePath), error: e.message });
    }
  }

  // Owner-authorised replacements are separate from unchanged original bodies.
  // They are appended, never interleaved: existing topic/asset identities stay stable.
  if (process.argv.includes('--jss3-supplements')) {
    try {
      assertJss3SupplementCorpus(jss3SupplementSources);
      const supplements = buildJss3SupplementRows(rows, root, schoolCode);
      rows.push(...supplements);
      console.log('\nJSS3 OWNER-AUTHORISED SUPPLEMENTS (new material, original holds retained):');
      supplements.forEach((row, i) => console.log(`  ${JSS3_SUPPLEMENTS[i].id} | ${JSS3_SUPPLEMENTS[i].gapIds.join(',')} | ${row.termLabel} | ${row.title} | sha256=${supplementBodyHash(row.sourceReference)}`));
    } catch (e: any) {
      errors.push({ file: '__jss3_supplements__', error: e.message });
    }
  }

  // Primary 4 researched packages enter through this existing ingestion pipeline.
  // Dry runs may display pending content; --yes is blocked until approval and verification.
  if (primary4Supplements) {
    try {
      assertPrimary4SupplementCorpus();
      const supplements = buildPrimary4SupplementRows(rows, root, schoolCode);
      rows.push(...supplements);
      console.log(`\nPRIMARY 4 RESEARCHED SUPPLEMENTS: ${supplements.length} rows appended to the source audit.`);
      const approvalIssues = primary4SupplementApprovalIssues();
      if (approvalIssues.length) {
        console.log('PRIMARY 4 SUPPLEMENT APPROVAL GATE — dry-run only; --yes is blocked:');
        for (const issue of approvalIssues) console.log(`  ${issue}`);
        if (yes) errors.push({ file: '__primary4_supplements__', error: 'Owner approval and independent pedagogical verification are required before --yes.' });
      }
    } catch (e: any) {
      errors.push({ file: '__primary4_supplements__', error: e.message });
    }
  }

  // One sequence per complete bucket, retaining stable file/section/topic order.
  const bucketKey = (r: Row) => JSON.stringify([r.className, r.subjectName, r.termLabel]);
  const normalRows = rows.filter(r => r.className !== 'SS 3');
  const examRows = rows.filter(r => r.className === 'SS 3');
  const nextOrder = new Map<string, number>();
  const preservedSequenceErrors: string[] = [];
  for (const r of normalRows) {
    const key = bucketKey(r);
    if (r.preserveOrderIndex) {
      const expected = (nextOrder.get(key) ?? 0) + 1;
      if (r.orderIndex !== expected) preservedSequenceErrors.push(`${sourceIdentity(r.filePath)}: expected append order #${expected}, received #${r.orderIndex}`);
      nextOrder.set(key, r.orderIndex);
      continue;
    }
    r.orderIndex = (nextOrder.get(key) ?? 0) + 1;
    nextOrder.set(key, r.orderIndex);
  }
  // Compare topic bodies only within the SAME class/subject/term. Reporting
  // partial overlap as well as whole-file copies prevents duplicated lessons.
  const contentFiles = new Map<string, Set<string>>();
  const contentLabels = new Map<string, string>();
  const identities = new Set<string>();
  const identityCollisions: string[] = [];
  for (const r of rows) {
    const normalized = r.sourceReference.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
    const hash = createHash('sha256').update(normalized).digest('hex');
    const key = JSON.stringify([bucketKey(r), hash]);
    const files = contentFiles.get(key) ?? new Set<string>();
    files.add(sourceIdentity(r.filePath));
    contentFiles.set(key, files);
    contentLabels.set(key, `${r.className} / ${r.subjectName} / ${r.termLabel} / ${r.title}`);
    // Curriculum identity is positional within a class/subject/term sequence.
    // A title may legitimately repeat in different weeks, so title+source_file
    // must not be treated as unique. Match the ordered import plan instead.
    const identity = JSON.stringify([bucketKey(r), r.orderIndex]);
    if (identities.has(identity)) {
      identityCollisions.push(
        `${sourceIdentity(r.filePath)} / ${r.className} / ${r.subjectName} / ${r.termLabel} / order #${r.orderIndex} / ${r.weekLabel} / ${r.title}`,
      );
    }
    identities.add(identity);
  }
  const duplicates = [...contentFiles.entries()].filter(([, files]) => files.size > 1);
  // ── JSS3 Third-Term reconciliation gates ────────────────────────────────
  // Hard blockers: an instructional JSS3 Third-Term row, any JSS3 Computer Studies
  // row, a claimed exact duplicate with no identical First/Second-Term row, or a
  // reviewed Third-Term source that is absent from a run that includes Third-Term files.
  const normalizedBodyHash = (body: string) =>
    createHash('sha256').update(body.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()).digest('hex');
  const jss3Gate: string[] = [];
  for (const r of rows) {
    if (r.className !== 'JSS 3') continue;
    if (r.termLabel === '3rd Term') {
      jss3Gate.push(`JSS 3 Third Term must have zero instructional rows: ${sourceIdentity(r.filePath)} / ${r.subjectName} / ${r.weekLabel} / ${r.title}`);
    }
    if (JSS3_EXCLUDED_SUBJECTS.includes(r.subjectName)) {
      jss3Gate.push(`JSS 3 ${r.subjectName} is excluded but has a row: ${sourceIdentity(r.filePath)} / ${r.termLabel} / ${r.weekLabel} / ${r.title}`);
    }
  }
  for (const claim of jss3ThirdTermClaims) {
    const claimed = normalizedBodyHash(claim.bodyHashInput);
    const proven = rows.some(r =>
      r.className === 'JSS 3'
      && r.termLabel === claim.duplicateOf.term
      && path.basename(r.filePath) === claim.duplicateOf.basename
      && canonicalJss3Week(r.weekLabel) === claim.duplicateOf.week
      && normalizedBodyHash(r.sourceReference) === claimed);
    if (!proven) {
      jss3Gate.push(`Claimed exact duplicate is not identical to its ${claim.duplicateOf.term} row: ${claim.source} / week ${claim.week} / ${claim.title} (expected ${claim.duplicateOf.basename} week ${claim.duplicateOf.week})`);
    }
  }
  if (jss3ThirdTermFilesSeen.size > 0) {
    for (const f of JSS3_THIRD_TERM_REVIEWED_SOURCES) {
      if (!jss3ThirdTermFilesSeen.has(f)) jss3Gate.push(`Reviewed JSS 3 Third-Term source is missing from this run: ${f}`);
    }
  }
  // Fail-closed controls for the held entries: none may be in the row set, and
  // each one whose source file was read must have been located and held.
  const jss3PendingGate: string[] = [
    ...findJss3PendingLeaks(rows.map(r => ({
      className: r.className, termLabel: r.termLabel, basename: path.basename(r.filePath),
      subjectName: r.subjectName, weekLabel: r.weekLabel, title: r.title,
    }))),
    ...unconfirmedJss3PendingEntries(jss3PendingFilesSeen, jss3PendingHeldKeys),
  ];
  const subjectTokensSeen = new Set(normalRows.map(r => r.subjectName));

  // Optional machine-readable dry-run export. This is an audit artifact only:
  // it is written before the blocker decision and never opens a database connection.
  if (jsonReportPath) {
    const reportRows = normalRows.filter(row => row.className === 'JSS 2').map(row => {
      const sourceReferenceHash = createHash('sha256').update(row.sourceReference).digest('hex');
      const slideNumbers = [...row.sourceReference.matchAll(/SLIDE\s+(\d+)/g)].map(match => Number(match[1]));
      return {
        class_name: row.className,
        subject: row.subjectName,
        term_label: row.termLabel,
        order_index: row.orderIndex,
        title: row.title,
        source_week: row.weekLabel,
        source_file: sourceIdentity(row.filePath),
        source_content_sha256: sourceReferenceHash,
        source_text_chars: row.sourceReference.length,
        source_slide_start: slideNumbers.length ? Math.min(...slideNumbers) : null,
        source_slide_end: slideNumbers.length ? Math.max(...slideNumbers) : null,
      };
    });
    writeSs1Plan(path.resolve(jsonReportPath), JSON.stringify({
      schema_version: 'curriculum-import-dry-run-v1',
      class_name: 'JSS 2',
      row_count: reportRows.length,
      rows: reportRows,
    }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log('Wrote machine-readable JSS 2 dry-run report: ' + path.resolve(jsonReportPath));
  }

  // ── Report ──────────────────────────────────────────────────────────────
  console.log(`Parsed ${rows.length} topic row(s) from ${parsedFiles.size} file(s).\n`);
  console.log(`SS 3 audit-only: ${examRows.length} topic row(s); excluded from normal curriculum and subject creation.`);
  for (const file of new Set(examRows.map(r => sourceIdentity(r.filePath)))) console.log(`  SS 3: ${file}`);

  const byBucket = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.className} / ${r.subjectName} / ${r.termLabel}`;
    byBucket.set(key, (byBucket.get(key) ?? 0) + 1);
  }
  console.log('Breakdown (class / subject / term → topic count):');
  for (const [key, count] of [...byBucket.entries()].sort()) {
    console.log(`  ${key}: ${count}`);
  }

  const shortBodies = rows.filter(r => r.sourceReference.length < 60);
  if (shortBodies.length > 0) {
    console.log(`\n${shortBodies.length} row(s) have very short source text (<60 chars) — likely scheme-of-work`);
    console.log('table entries rather than real lesson content (see file-level comment above).');
    console.log('These are still included below; spot-check before generating exercises from them.');
  }

  console.log(`\nNormal-curriculum subject names (only created after audit passes, if new — school_code='${schoolCode}'):`);
  for (const s of [...subjectTokensSeen].sort()) console.log(`  ${s}`);

  if (unmappedClass.size > 0) {
    console.log(`\n${unmappedClass.size} file(s) BLOCKED — class not recognized:`);
    for (const f of unmappedClass) console.log(`  ${f}`);
  }
  if (classFolderConflicts.size > 0) {
    console.log(`\n${classFolderConflicts.size} file(s) BLOCKED — filename and folder name different classes (a stale or copied filename can file a document under the wrong class):`);
    for (const f of classFolderConflicts) console.log(`  ${f}`);
    console.log('Rename the file, or move it into the folder of the class it really belongs to, then re-run the audit.');
  }
  if (crossClassDuplicates.size > 0) {
    console.log(`\n${crossClassDuplicates.size} file(s) BLOCKED — byte-identical to a file in a different class (one of them is a copy and would put another class's lessons here):`);
    for (const f of crossClassDuplicates) console.log(`  ${f}`);
    console.log('Open both files, decide which class owns it, and exclude the copy (primaryCurriculumResolutions.ts), or record the pair as kept in both classes.');
  }
  if (wrongSchoolCode.size > 0) {
    const other =schoolCode === 'primary' ? 'secondary' : 'primary';
    console.log(`\n${wrongSchoolCode.size} file(s) skipped — class belongs to '${other}', not '${schoolCode}':`);
    for (const f of wrongSchoolCode) console.log(`  ${f}`);
    console.log(`(Re-run this same --root with --school-code ${other} to pick these up correctly.)`);
  }
  if (noWeekMarkers.length > 0) {
    console.log(`\n${noWeekMarkers.length} section(s) BLOCKED — no parseable week/topic structure:`);
    for (const f of noWeekMarkers) console.log(`  ${f}`);
  }
  if (sourceExclusions.length > 0) {
    console.log(`\\nVerified JSS2 source exclusions (corrupt file retained in provenance; sibling source used): ${sourceExclusions.length}`);
    for (const item of sourceExclusions) {
      console.log(`  ${item.file} → ${item.replacement}`);
      console.log(`    ${item.reason}`);
    }
  }
  if (errors.length > 0) {
    console.log(`\n${errors.length} file(s) failed to read:`);
    for (const e of errors) console.log(`  ${e.file}: ${e.error}`);
  }
  if (subjectConflicts.size > 0) {
    console.log(`\nSubject signal conflict — review source/mapping before import: ${subjectConflicts.size}`);
    for (const item of subjectConflicts) console.log(`  ${item}`);
  }
  if (suspiciousTopics.size > 0) {
    console.log(`\nSuspicious parsed topic title — review source/parser before import: ${suspiciousTopics.size}`);
    for (const item of suspiciousTopics) console.log(`  ${item}`);
  }
  if (exactDuplicateFiles.length > 0) {
    console.log(`\nExact byte duplicate source files ignored (non-blocking): ${exactDuplicateFiles.length}`);
    for (const item of exactDuplicateFiles) {
      console.log(`  ${item.duplicate} → canonical ${item.canonical}`);
    }
  }

  for (const [label, items] of [
    ['Missing term', [...missingTerm]],
    ['Unsupported source format — convert/review before import', unsupported.map(sourceIdentity)],
    ['Fallback subject — review source/mapping before import', [...fallbackSubjects]],
    ['Database source identity collision — review before import', identityCollisions],
  ] as Array<[string, string[]]>) {
    if (items.length) {
      console.log(`\n${label}: ${items.length}`);
      for (const item of items) console.log(`  ${item}`);
    }
  }
  for (const [key, files] of duplicates) {
    console.log(`\nDUPLICATE normalized content: ${contentLabels.get(key)}`);
    for (const file of files) console.log(`  ${file}`);
  }
  if (preservedSequenceErrors.length > 0) {
    console.log(`\nPreserved supplement sequence conflict: ${preservedSequenceErrors.length}`);
    for (const item of preservedSequenceErrors) console.log(`  ${item}`);
  }
  if (jss3Gate.length > 0) {
    console.log(`\nJSS3 Third-Term reconciliation gate FAILED: ${jss3Gate.length}`);
    for (const item of jss3Gate) console.log(`  ${item}`);
  }
  if (jss3ThirdTermRecords.length > 0) {
    const csvCell = (v: string) => `"${v.replace(/"/g, '""').replace(/[\r\n]+/g, ' ')}"`;
    console.log('\nJSS3 THIRD-TERM SOURCE -> DESTINATION MAP (csv)');
    console.log('subject,source_file,original_term,source_week,source_heading,kind,classification,destination_term,duplicate_of,source_content_sha256,note');
    for (const rec of jss3ThirdTermRecords) {
      console.log([
        rec.subject, rec.basename, rec.originalTerm, rec.week, rec.title, rec.kind, rec.classification,
        rec.destination, rec.duplicateOf, rec.bodyForHash ? normalizedBodyHash(rec.bodyForHash) : '', rec.note,
      ].map(csvCell).join(','));
    }
    console.log('END JSS3 THIRD-TERM MAP');
  }
  if (jss3PendingHeld.length > 0 || jss3PendingGate.length > 0) {
    console.log(`\nJSS3 PENDING ENTRIES — HELD, NOT IMPORTED (visible for audit only; excluded from the import plan): ${jss3PendingHeld.length}`);
    for (const h of jss3PendingHeld) {
      console.log(`  HELD: ${h.entry.className} / ${h.entry.subject} / original term ${h.entry.originalTerm} / ${h.source} / ${h.weekLabel} (manifest: ${h.entry.manifestWeek}) / ${h.entry.title}`);
      console.log(`        source reference: ${h.bodyChars} chars, normalized sha256 ${h.bodySha256}; status: ${h.entry.integrationStatus}; approval: ${h.entry.approval}`);
      console.log(`        reason: ${h.reason}`);
    }
    if (jss3PendingGate.length > 0) {
      console.log(`JSS3 pending-entry control FAILED: ${jss3PendingGate.length}`);
      for (const item of jss3PendingGate) console.log(`  ${item}`);
    }
  }
  console.log('\nNormal curriculum order (1-based, per class/subject/term):');
  for (const r of normalRows) {
    console.log(`  ${r.className} / ${r.subjectName} / ${r.termLabel} #${r.orderIndex}: ${sourceIdentity(r.filePath)} / ${r.weekLabel} / ${r.title}`);
  }
  const approvedRtfProblems: string[] = [];
  for (const { rtf, converted, entry } of approvedRtf) {
    const parsed = normalRows.filter(r => r.filePath === converted);
    const problems = verifyApprovedConversionRows(entry, parsed);
    console.log(`\nApproved RTF conversion ${entry.id}: ${sourceIdentity(rtf)} (sha256 ${entry.rtfSha256}) → ${sourceIdentity(converted)}: ${problems.length ? 'MISMATCH' : `verified ${parsed.length} rows`}`);
    for (const p of problems) { console.log(`  ${p}`); approvedRtfProblems.push(`${entry.id}: ${p}`); }
  }
  const blocked = unmappedClass.size + classFolderConflicts.size + crossClassDuplicates.size + missingTerm.size + noWeekMarkers.length + errors.length
    + unsupported.length + fallbackSubjects.size + duplicates.length + identityCollisions.length
    + subjectConflicts.size + suspiciousTopics.size + jss3Gate.length + preservedSequenceErrors.length + approvedRtfProblems.length;
  if (blocked || jss3PendingGate.length > 0 || allFiles.length === 0) {
    console.log(`\nAUDIT BLOCKED — resolve the reported conditions before import. No database changes made.${allFiles.length === 0 ? ' No supported source files found.' : ''}`);
    process.exitCode = 1;
    return;
  }
  console.log('\nFILE AUDIT PASSED — this does not certify curriculum completeness or existing database compatibility.');
  if (!yes) {
    console.log('Dry run only — no database connection or changes. Review the report before using --yes.');
    return;
  }
  if (normalRows.length === 0) {
    console.log('No normal curriculum rows to insert; no database connection or subject creation.');
    return;
  }

  // ── Insert ──────────────────────────────────────────────────────────────
  // The audit has passed. Only now load/connect to the database.
  const { pool } = await import('./pool.js');
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('LOCK TABLE subjects, topics IN SHARE ROW EXCLUSIVE MODE');
      const query = (sql: string, params?: unknown[]) => client.query(sql, params);
      const subjectNames = [...subjectTokensSeen];
      await query(
        `INSERT INTO subjects(school_code, name)
         SELECT $1, name
         FROM unnest($2::text[]) AS requested(name)
         ON CONFLICT (school_code, name) DO NOTHING`,
        [schoolCode, subjectNames],
      );

      const { rows: subjectRows } = await query(
        'SELECT id, name FROM subjects WHERE school_code=$1 AND name = ANY($2::text[])',
        [schoolCode, subjectNames],
      );
      const subjectIdByName = new Map<string, number>(
        subjectRows.map((row: { id: number; name: string }) => [row.name, row.id]),
      );
      for (const name of subjectNames) {
        if (!subjectIdByName.has(name)) {
          throw new Error(`Subject lookup failed after upsert: ${name}. Nothing will be written.`);
        }
      }

      type PlannedDbRow = {
        subject_id: number;
        class_name: string;
        term_label: string;
        title: string;
        source_reference: string;
        order_index: number;
        source_file: string;
      };
      assertNoJss3PendingLeak(normalRows.map(r => ({
        className: r.className, termLabel: r.termLabel, basename: path.basename(r.filePath),
        subjectName: r.subjectName, weekLabel: r.weekLabel, title: r.title,
      })));
      const plannedRows: PlannedDbRow[] = normalRows.map(r => ({
        subject_id: subjectIdByName.get(r.subjectName)!,
        class_name: r.className,
        term_label: r.termLabel,
        title: r.title,
        source_reference: r.sourceReference,
        order_index: r.orderIndex,
        source_file: path.basename(r.filePath),
      }));
      const plannedPayload = JSON.stringify(plannedRows);

      // A rerun must not mix a newly numbered batch with a previous, different
      // sequence. Check every existing row in the affected buckets against the
      // complete audited plan before inserting anything.
      const { rows: incompatibleExisting } = await query(
        `WITH planned AS (
           SELECT *
           FROM jsonb_to_recordset($2::jsonb) AS p(
             subject_id integer,
             class_name text,
             term_label text,
             title text,
             source_reference text,
             order_index integer,
             source_file text
           )
         ),
         buckets AS (
           SELECT DISTINCT subject_id, class_name, term_label FROM planned
         )
         SELECT t.class_name, s.name AS subject_name, t.term_label, t.order_index
         FROM topics t
         JOIN subjects s ON s.id=t.subject_id
         JOIN buckets b
           ON b.subject_id=t.subject_id
          AND b.class_name=t.class_name
          AND b.term_label=t.term_label
         WHERE t.school_code=$1
           AND NOT EXISTS (
             SELECT 1 FROM planned p
             WHERE p.subject_id=t.subject_id
               AND p.class_name=t.class_name
               AND p.term_label=t.term_label
               AND p.order_index=t.order_index
               AND p.title=t.title
               AND p.source_file=t.source_file
               AND (p.source_reference=t.source_reference OR t.source_file LIKE 'P4-RESEARCHED-%')
           )
         LIMIT 1`,
        [schoolCode, plannedPayload],
      );
      if (incompatibleExisting[0]) {
        const bad = incompatibleExisting[0];
        throw new Error(
          `Existing curriculum differs from audited sequence: ${bad.class_name} / ${bad.subject_name} / ${bad.term_label} / order #${bad.order_index}. Review separately; nothing will be overwritten.`,
        );
      }

      // Refresh only exact-identity researched package rows whose approved
      // lesson source changed. Original archive rows are never rewritten here.
      const refreshedPackages = await refreshPrimary4PackageRows(query, schoolCode, plannedRows);
      if (refreshedPackages.refreshedCount > 0) {
        console.log(`\\n↻ Refreshed ${refreshedPackages.refreshedCount} approved Primary 4 researched lesson source(s); retired ${refreshedPackages.closedAssessmentCount} stale assessment(s).`);
      }

      // Keep write round-trips bounded while avoiding thousands of per-topic
      // queries. The complete import still commits or rolls back atomically.
      const IMPORT_BATCH_SIZE = 200;
      let inserted = 0;
      for (let offset = 0; offset < plannedRows.length; offset += IMPORT_BATCH_SIZE) {
        const batch = plannedRows.slice(offset, offset + IMPORT_BATCH_SIZE);
        const result = await query(
          `WITH planned AS (
             SELECT *
             FROM jsonb_to_recordset($2::jsonb) AS p(
               subject_id integer,
               class_name text,
               term_label text,
               title text,
               source_reference text,
               order_index integer,
               source_file text
             )
           )
           INSERT INTO topics(
             school_code,subject_id,class_name,term_label,title,
             source_reference,order_index,source_file,created_by
           )
           SELECT $1,p.subject_id,p.class_name,p.term_label,p.title,
                  p.source_reference,p.order_index,p.source_file,NULL
           FROM planned p
           ON CONFLICT ON CONSTRAINT topics_ingestion_dedupe DO NOTHING
           RETURNING id`,
          [schoolCode, JSON.stringify(batch)],
        );
        inserted += result.rowCount ?? result.rows.length;
      }

      // Verify the complete audited plan after insertion, still inside the
      // transaction. A missing or changed position aborts rather than commits.
      const { rows: invalidPersisted } = await query(
        `WITH planned AS (
           SELECT *
           FROM jsonb_to_recordset($2::jsonb) AS p(
             subject_id integer,
             class_name text,
             term_label text,
             title text,
             source_reference text,
             order_index integer,
             source_file text
           )
         )
         SELECT p.class_name, s.name AS subject_name, p.term_label, p.order_index
         FROM planned p
         JOIN subjects s ON s.id=p.subject_id
         LEFT JOIN topics t
           ON t.school_code=$1
          AND t.subject_id=p.subject_id
          AND t.class_name=p.class_name
          AND t.term_label=p.term_label
          AND t.order_index=p.order_index
          AND t.title=p.title
          AND t.source_file=p.source_file
          AND t.source_reference=p.source_reference
         WHERE t.id IS NULL
         LIMIT 1`,
        [schoolCode, plannedPayload],
      );
      if (invalidPersisted[0]) {
        const bad = invalidPersisted[0];
        throw new Error(
          `Persisted curriculum does not match audited row: ${bad.class_name} / ${bad.subject_name} / ${bad.term_label} / order #${bad.order_index}. Nothing will be committed.`,
        );
      }
      const existingIdentical = plannedRows.length - inserted;
      await client.query('COMMIT');
      console.log(`\n✓ Inserted ${inserted} new topic row(s); verified ${existingIdentical} identical existing row(s).`);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Rollback failed after import error:', rollbackError);
      }
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(e => { console.error('AUDIT/IMPORT BLOCKED:', e); process.exitCode = 1; });
}
