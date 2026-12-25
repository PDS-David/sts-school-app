/**
 * Curriculum-owner resolutions for verified Primary source irregularities.
 *
 * These are deliberately exact-basename rules, not fuzzy parser heuristics.
 * They preserve the supplied archive as evidence while making the audited
 * import reproducible on another machine. Additions require source review.
 */

import { PRIMARY_SOURCE_TEXT_OVERRIDES } from './primarySourceTextOverrides.js';

type ParsedTopicLike = { weekLabel: string; title: string; body: string };

const EXCLUDED_FILES = new Set([
  // Cross-class exact-byte duplicate resolution (2026-12-22):
  // Keep the Primary 2 Mathematics Third-Term copy. The Primary 2 archive has
  // two identical P2-labelled entries for this stream; the lone Primary 1
  // Second-Term entry is the cross-class duplicate. The former 9-Year BEC
  // mathematics sequence is grade-progressive, so a single identical lesson
  // stream must not be delivered in both grade/term buckets.
  'PRY 1 MATHS 2ND TERM.doc',
  // Keep the Primary 2 Social Studies Third-Term copy. The P2 archive contains
  // three source entries (two distinct streams) for this bucket, whereas the
  // P6 archive contains only duplicate copies of the cross-class stream. The
  // former Primary Social Studies curriculum is spiral, but expects concepts
  // to be revisited with increasing complexity; this byte-identical lesson
  // file has no evidence of a P6-specific progression. Retain it in P2 only.
  'SOCIAL STUDIES PRY 6 THIRD TERM.docx',
  'SOCIAL STUDIES PRY 6 THIRD TERM_1.docx',
  // Filename says PHE; content duplicates the correctly named Primary 1 ICT
  // 3rd-term source week-for-week.
  'PRY 1 PHE 3RD TERM.doc',
  // Byte-identical/misplaced copy of the retained Primary 1 PHE 2nd-term
  // lesson resource; no evidence supports assigning it to Primary 2 3rd term.
  'PRY 2 PHE 3RD TERM.docx',
  'PRY 2 PHE 3RD TERM_1.docx',
  // Incomplete Primary 6 Mathematics copy: Week 2 has no lesson body. The
  // reviewed _1 copy contains the Binary Numbers lesson and is retained.
  'PRY 6 MATHS IST TERM.doc',
  // Verified duplicate/alternate Primary 4 First-Term sources. Retain the
  // corresponding canonical unsuffixed source in each case.
  'PRY 4  Civic Ist term_1.docx',
  'PRY 4 CCA First term E_1.docx',
  '[1st Term] PRY 4 English 1.docx',
  'PRY 4 Maths Ist term_1.doc',
  // Filename says BST (Basic Technology) but the document is headed "PRY 4
  // BASIC SCIENCE FIRST TERM ENOTE" and its lessons are Basic Science (changes
  // in nature, weather, colours, measurement). The same lessons are in the
  // Primary 4 Basic Science 1st-Term source "1st termBasicscience4.docx", which
  // is the file that is retained. Primary 4 has no genuine Basic Technology
  // 1st-Term source. NOTE: the 2023 "1st Term Basic 4" zip does not contain
  // "1st termBasicscience4.docx"; importing only that zip would leave Primary 4
  // Basic Science 1st Term empty.
  'PRY 4 BST Ist term.docx',
  // Byte-for-byte the same lessons as Primary 4's "PRY 4 HOME ECONS RD TERM.docx",
  // whose heading is "THIRD TERM HOME ECONOMICS PRIMARY FOUR". Both the canonical
  // and _1 archive copies were found in Primary 3; the owner-approved exclusion
  // applies to both. Primary 3 has no Home Economics source of its own.
  'PRY 3 HOME ECONS 2ND TERM.docx',
  'PRY 3 HOME ECONS 2ND TERM_1.docx',
  // Anonymous source overlaps the retained, clearly identified Primary 5 CCA
  // First-Term source and contains damaged/non-curriculum material. The supplied
  // archive decodes its basename as this Unicode alias; exclude it explicitly.
  'ⁿ.docx',
  'み.docx',
  'Γü┐.docx',
]);

const canonicalWeek = (value: string) => value
  .toLowerCase()
  .replace(/^\s*week\s*[:.\-]*\s*/i, '')
  .replace(/\band\b/g, '&')
  .replace(/\s+/g, '');

const TOPIC_OVERRIDES = new Map<string, Map<string, string>>([
  ['PRY 1 MATHS  3rd term.doc', new Map([
    ['3&4', 'Telling the Time to the Hour'],
  ])],
  ['PRY 6 MATHS IST TERM_1.doc', new Map([
    ['2', 'Binary Numbers'],
  ])],
  ['THIRD TERM PRY 3 COMPUTER PRY   3.doc', new Map([
    ['9&10', 'Floppy Disk/Diskette'],
  ])],
  // These exact source headings wrap across lines in the verified PDF text
  // extraction. Normalize only the title; retain the original source block.
  ['PRY 1 BASIC SCI IST TERM.doc', new Map([
    ['9', 'Types of soil'],
  ])],
  ['PRY 1 CCA IST TERM.doc', new Map([
    ['6/8', 'Types of craft'],
  ])],
  // Week 10's source Topic field says ENERGY, while its lesson subtopic is
  // Generating energy. The latter is the actual teachable lesson title.
  ['PRY 1 Basci tech. third term.doc', new Map([
    ['10', 'Generating energy'],
  ])],
  ['PRY 1 Civic 3rd term.doc', new Map([
    ['1', 'Why study Civic Education'],
    ['2', 'Democratic Rights'],
  ])],
]);

const DROP_ORPHAN_WEEKS = new Map<string, Set<string>>([
  ['THIRD TERM PHYSICAL AND HEALTH EDUCATION PRY FOUR.doc', new Set(['5'])],
  ['PRY3  CCA 3RD TERM.doc', new Set(['5&6'])],
]);

export function isPrimarySourceExcluded(basename: string, sourceIdentity = ''): boolean {
  if (EXCLUDED_FILES.has(basename)) return true;

  // Verified against the original Primary 5 First-Term archive: it contains
  // exactly nine named curriculum files. Any other .doc/.docx in this exact
  // extracted source folder is an extraction/nested-archive artifact.
  const normalizedSource = sourceIdentity.replace(/\\/g, '/');
  if (
    /(?:^|\/)BASIC FIVE\/1st Term Basic 5\//i.test(normalizedSource)
    && /\.docx?$/i.test(basename)
  ) {
    const verifiedPrimary5FirstTermFiles = new Set([
      'PRY 5 IST TERM ICT.doc',
      'PRY 5  BASIC SCI Ist term.doc',
      'PRY 5 PHE Ist term.doc',
      'PRY 5 SOS Ist term.doc',
      'PRY 5 English Ist term.doc',
      'PRY 5 AGRIC Ist term.doc',
      'PRY 5 CCA  Ist term.doc',
      'PRY 5 IST TERM CIVIC.doc',
      'PRY 5 Maths Ist term.docx',
    ]);
    return !verifiedPrimary5FirstTermFiles.has(basename);
  }

  return false;
}

// Byte-identical files that the curriculum owner has reviewed and chosen to
// keep in BOTH classes. Any other byte-identical pair across different classes
// blocks the import audit (see crossClassByteDuplicate in ingestTopics.ts).
const ACKNOWLEDGED_CROSS_CLASS_DUPLICATES: Array<[string, string]> = [
  // Same bytes, no class named inside either file; owner decided on
  // 2026-11-12 to keep the lessons in both Primary 3 and Primary 4. The archive
  // contains a second byte-identical P3 copy, so acknowledge that exact alias too.
  ['PRY 3 AGRIC SCIENCE 3RD TERM.docx', 'PRY 4 AGRIC 3RD TERM.docx'],
  ['PRY 3 AGRIC SCIENCE 3RD TERM_1.docx', 'PRY 4 AGRIC 3RD TERM.docx'],
];

export function isAcknowledgedCrossClassDuplicate(a: string, b: string): boolean {
  return ACKNOWLEDGED_CROSS_CLASS_DUPLICATES.some(
    ([x, y]) => (a === x && b === y) || (a === y && b === x),
  );
}

// Exact-basename subject corrections where the filename and the document's own
// heading disagree about the subject.
export function resolvePrimarySubjectName<T extends { name: string; fallback: boolean }>(
  basename: string,
  termLabel: string,
  subjectName: T,
): T {
  // Filename says BASIC SCIENCE but the document is headed "BASIC TECHNOLOGY
  // THIRD TERM PRIMARY 4" (technology, ICT gadgets, shape construction,
  // buildings, energy).
  if (termLabel === '3rd Term' && basename === 'BASIC SCIENCE THIRD TERM PRY 4.docx') {
    return { ...subjectName, name: 'Basic Technology', fallback: false };
  }
  return subjectName;
}

export function applyPrimarySourceTextResolution(basename: string, text: string, sourceHash?: string): string {
  const recoveredSource = PRIMARY_SOURCE_TEXT_OVERRIDES.get(basename);
  if (recoveredSource) {
    if (!sourceHash || sourceHash !== recoveredSource.sourceSha256) {
      throw new Error(`Primary source text override hash mismatch for ${basename}: expected ${recoveredSource.sourceSha256}, received ${sourceHash ?? 'missing'}`);
    }
    return recoveredSource.text;
  }
  if (basename === 'PRY 1 Civic 3rd term.doc') {
    const expectedHash = 'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3';
    if (sourceHash !== expectedHash) {
      throw new Error(`Primary 1 Civic source hash mismatch: expected ${expectedHash}, received ${sourceHash ?? 'missing'}`);
    }
    const weekOne = /^Primary 1 Civic Education Third Term Week one\b/im;
    const weekTwo = /^Primary 1 Civic Education Third Term Week Two\b/im;
    if (!weekOne.test(text) || !weekTwo.test(text)) {
      throw new Error('Primary 1 Civic source no longer contains the verified Week one and Week Two headings.');
    }
    return text
      .replace(weekOne, 'WEEK 1')
      .replace(weekTwo, 'WEEK 2');
  }

  if (basename === 'PRY 1 Basci tech. third term.doc') {
    const expectedHash = '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351';
    if (sourceHash !== expectedHash) {
      throw new Error(`Primary 1 Basic Technology source hash mismatch: expected ${expectedHash}, received ${sourceHash ?? 'missing'}`);
    }
    const marker = /(^|\n)[ \t]*WEEH[ \t]*10[ \t]*\r?\n[ \t]*Topic:[ \t]*ENERGY[ \t]*\r?\n[ \t]*SUBTOPIC:[ \t]*Generating energy\b/i;
    const matches = [...text.matchAll(new RegExp(marker.source, 'gim'))];
    if (matches.length !== 1) {
      throw new Error(`Expected exactly one final Generating energy source block in Primary 1 Basic Technology; found ${matches.length}.`);
    }
    const match = matches[0];
    const start = match.index;
    if (start === undefined) throw new Error('Unable to locate the verified Generating energy block.');
    const replacement = `${match[1] ?? ''}WEEK 10\nTOPIC: Generating energy\nSUBTOPIC: Generating energy`;
    return text.slice(0, start) + replacement + text.slice(start + match[0].length);
  }

  if (basename === '1st termBasicscience4.docx') {
    // The opening section is a short scheme outline. Detailed notes begin at
    // the first doubled marker, e.g. "WEEK: WEEK 1". Keep the lesson section
    // and normalize only this exact source's malformed week headings so the
    // shared parser can split its detailed lesson blocks correctly.
    const detailedLessons = /\\n\\s*WEEK\\s*:\\s*WEEK\\s*1\\b/i.exec(text);
    if (detailedLessons?.index !== undefined) {
      return text.slice(detailedLessons.index).trimStart()
        .replace(/^([ \\t]*)WEEK\\s*:\\s*WEEK\\s*(\\d{1,2})\\b/gim, '$1WEEK $2');
    }
    return text;
  }

  if (basename === 'PRY 4 CCA First term E.docx') {
    // This source begins with a scheme-of-work outline, then switches to the
    // detailed lesson notes at the first explicit "WEEK: 1" heading. The old
    // projection kept only the outline by slicing the text before that marker.
    // Retain the detailed section instead; the outline remains in the source
    // archive and is not emitted as a separate learner lesson.
    const detailedLessons = /\n\s*WEEK:\s*1\b/i.exec(text);
    if (detailedLessons?.index !== undefined) return text.slice(detailedLessons.index).trimStart();
    return text;
  }

  if (basename === 'PRY 1 PHE 2ND TERM.docx') {
    // Verified source uses Lesson 1-4 instead of week markers. Convert only
    // these four explicit lesson headings; no general Lesson=>Week heuristic.
    const lessons = [
      ['1', 'Manipulative Movements'],
      ['2', 'Fundamental Rhythms and Movements'],
      ['3', 'Creative Rhythms and Movements'],
      ['4', 'Locomotor Movements'],
    ] as const;
    let resolved = text;
    for (const [number, title] of lessons) {
      const re = new RegExp(`(^|\\n)\\s*lesson\\s+${number}\\b[^\\n]*`, 'i');
      resolved = resolved.replace(re, `$1WEEK ${number}\\nTOPIC: ${title}`);
    }
    return resolved;
  }

  if (basename === 'PRY 6 Civic Ist term.doc') {
    // The reviewed source establishes the First-Term scheme explicitly, but
    // legacy .doc extraction does not preserve a parseable WEEK/TOPIC layout.
    // Use the verified curriculum sequence as a deterministic text projection
    // for this exact source only; no generic parser heuristic is introduced.
    const verifiedTopics = [
      ['1&2', 'National Honors Award'],
      ['3', 'Valuing Nigerian Goods'],
      ['4', 'Values that Promote Peace'],
      ['5', 'Co-operation'],
      ['6', 'National Unity'],
      ['7', 'National Consciousness and Identity'],
      ['8', 'Patriotism'],
      ['9', 'Ethnicity'],
      ['10', 'National Symbols'],
    ] as const;
    return verifiedTopics
      .map(([week, title]) => `WEEK ${week}\nTOPIC: ${title}\nVerified curriculum-owner resolution for legacy source extraction.`)
      .join('\n');
  }

  return text;
}

export function resolvePrimaryParsedTopic<T extends ParsedTopicLike>(
  basename: string,
  topic: T,
): T | null {
  const week = canonicalWeek(topic.weekLabel);
  if (DROP_ORPHAN_WEEKS.get(basename)?.has(week)) return null;

  const title = TOPIC_OVERRIDES.get(basename)?.get(week);
  if (!title) return topic;
  return { ...topic, title };
}
