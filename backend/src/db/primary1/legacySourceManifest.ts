import { parseTopics, type ParsedTopic } from '../ingestTopics.js';
import { applyPrimarySourceTextResolution, resolvePrimaryParsedTopic } from '../primaryCurriculumResolutions.js';
import type { Primary1PlannedLegacyTopic } from './legacyTopicReconciliation.js';

export const PRIMARY1_ARCHIVE_SHA256 = 'ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0';

export const PRIMARY1_LEGACY_SOURCE_FILES = [
  {
    basename: 'PRY 1 ENGLISH IST TERM(1).doc',
    subjectName: 'English Language',
    termLabel: '1st Term',
    sha256: '59761b3ee5c29a3cb3c0331873117ee0b889e4f3df26375ecb6680e658ddb0a7',
    expectedBlocks: 10,
  },
  {
    basename: 'PRY 1 BASIC SCI IST TERM.doc',
    subjectName: 'Basic Science',
    termLabel: '1st Term',
    sha256: '71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219',
    expectedBlocks: 9,
  },
  {
    basename: 'PRY 1 CCA IST TERM.doc',
    subjectName: 'Cultural & Creative Arts',
    termLabel: '1st Term',
    sha256: 'a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338',
    expectedBlocks: 5,
  },
  {
    basename: 'PRY 1 Civic 3rd term.doc',
    subjectName: 'Civic Education',
    termLabel: '3rd Term',
    sha256: 'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3',
    expectedBlocks: 10,
  },
  {
    basename: 'PRY 1 Basci tech. third term.doc',
    subjectName: 'Basic Technology',
    termLabel: '3rd Term',
    sha256: '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351',
    expectedBlocks: 8,
  },
] as const;

export type Primary1ArchiveExtraction = {
  archive_sha256: string;
  documents: Array<{ basename: string; sha256: string; text: string }>;
};

/**
 * Parse the five fingerprint-pinned original Primary 1 source documents into
 * separate learner-addressable lesson blocks. No database access or writes.
 */
export function buildPrimary1PlannedLegacyTopics(
  extraction: Primary1ArchiveExtraction,
): Primary1PlannedLegacyTopic[] {
  if (extraction.archive_sha256 !== PRIMARY1_ARCHIVE_SHA256) {
    throw new Error(`Primary 1 source archive fingerprint mismatch: expected ${PRIMARY1_ARCHIVE_SHA256}, received ${extraction.archive_sha256}.`);
  }

  const planned: Primary1PlannedLegacyTopic[] = [];
  for (const source of PRIMARY1_LEGACY_SOURCE_FILES) {
    const matches = extraction.documents.filter(document => document.basename === source.basename);
    if (matches.length !== 1) {
      throw new Error(`Expected exactly one extracted source document named ${source.basename}; found ${matches.length}.`);
    }
    const document = matches[0];
    if (document.sha256 !== source.sha256) {
      throw new Error(`Source fingerprint mismatch for ${source.basename}: expected ${source.sha256}, received ${document.sha256}.`);
    }

    const resolvedText = applyPrimarySourceTextResolution(source.basename, document.text, document.sha256);
    const parsed = parseTopics(resolvedText)
      .map(topic => resolvePrimaryParsedTopic(source.basename, topic))
      .filter((topic): topic is ParsedTopic => topic !== null);

    if (parsed.length !== source.expectedBlocks) {
      throw new Error(`Expected ${source.expectedBlocks} source blocks for ${source.basename}; parsed ${parsed.length}.`);
    }
    parsed.forEach((topic, index) => {
      if (!topic.title.trim() || topic.body.trim().length < 100) {
        throw new Error(`Source block ${index + 1} in ${source.basename} is empty or too short to reconcile safely.`);
      }
      planned.push({
        subjectName: source.subjectName,
        termLabel: source.termLabel,
        sourceFile: source.basename,
        sourceSha256: document.sha256,
        sequence: index + 1,
        weekLabel: topic.weekLabel,
        title: topic.title,
        sourceReference: topic.body,
      });
    });
  }

  if (planned.length !== 42) {
    throw new Error(`Expected 42 Primary 1 legacy source blocks across the five pinned files; received ${planned.length}.`);
  }
  return planned;
}
