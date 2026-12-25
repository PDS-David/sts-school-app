export type Primary1PlannedLegacyTopic = {
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  sourceSha256: string;
  sequence: number;
  weekLabel: string;
  title: string;
  sourceReference: string;
};

export type Primary1ExistingLegacyTopic = {
  id: number;
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  orderIndex: number;
  title: string;
  sourceReference: string;
  hasSummary: boolean;
  generatedAssessmentId: string | null;
  completionCount: number;
  lessonCacheCount: number;
};

export type Primary1LegacyTopicUpdate = {
  id: number;
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  previousOrderIndex: number;
  temporaryOrderIndex: number;
  orderIndex: number;
  preservedTitle: string;
  sourceReference: string;
  matchedWeekLabel: string;
};

export type Primary1LegacyTopicInsert = {
  subjectName: string;
  termLabel: string;
  sourceFile: string;
  sourceSha256: string;
  orderIndex: number;
  weekLabel: string;
  title: string;
  sourceReference: string;
};

export type Primary1LegacyReconciliationPlan = {
  updates: Primary1LegacyTopicUpdate[];
  inserts: Primary1LegacyTopicInsert[];
  existingCount: number;
  plannedCount: number;
  resultingCount: number;
};

const SOURCE_RULES = [
  { file: 'PRY 1 ENGLISH IST TERM(1).doc', subject: 'English Language', term: '1st Term', sha256: '59761b3ee5c29a3cb3c0331873117ee0b889e4f3df26375ecb6680e658ddb0a7', planned: 10, existing: 2 },
  { file: 'PRY 1 BASIC SCI IST TERM.doc', subject: 'Basic Science', term: '1st Term', sha256: '71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219', planned: 9, existing: 2 },
  { file: 'PRY 1 CCA IST TERM.doc', subject: 'Cultural & Creative Arts', term: '1st Term', sha256: 'a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338', planned: 5, existing: 1 },
  { file: 'PRY 1 Civic 3rd term.doc', subject: 'Civic Education', term: '3rd Term', sha256: 'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3', planned: 10, existing: 8 },
  { file: 'PRY 1 Basci tech. third term.doc', subject: 'Basic Technology', term: '3rd Term', sha256: '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351', planned: 8, existing: 7 },
] as const;

const key = (subject: string, term: string, file: string) => [subject, term, file].join('|');
const normalize = (value: string) => value.normalize('NFKC').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('en');

function weekIdentity(value: string): string | null {
  const match = /^\\s*week\\s*[:.]?\\s*(\\d+(?:\\s*(?:&|and|,|-|\\/)\\s*\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)(?=\\b|\\s|$)/i.exec(value);
  if (!match) return null;
  const words: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
  return match[1].toLowerCase()
    .replace(/\\b(one|two|three|four|five|six|seven|eight|nine|ten)\\b/g, word => words[word])
    .replace(/\\band\\b/g, '&')
    .replace(/\\s+/g, '');
}

function sourceWeekIdentity(sourceReference: string): string | null {
  const firstLine = sourceReference.split(/\\r?\\n/, 1)[0] ?? '';
  return weekIdentity(firstLine);
}

function plannedWeekIdentity(topic: Primary1PlannedLegacyTopic): string | null {
  return weekIdentity(topic.weekLabel);
}

function findPlannedMatch(existing: Primary1ExistingLegacyTopic, planned: Primary1PlannedLegacyTopic[]): Primary1PlannedLegacyTopic | null {
  const file = existing.sourceFile;
  if (file === 'PRY 1 ENGLISH IST TERM(1).doc') {
    const title = normalize(existing.title);
    const target = title === 'phonemic awareness 2' ? 'Phonemic awareness 2'
      : title === 'phonics 4' ? 'Phonics 4' : null;
    return target ? planned.find(topic => normalize(topic.title) === normalize(target)) ?? null : null;
  }
  if (file === 'PRY 1 CCA IST TERM.doc') {
    return normalize(existing.title) === 'functional arts'
      ? planned.find(topic => plannedWeekIdentity(topic) === '2/3') ?? null
      : null;
  }
  const week = sourceWeekIdentity(existing.sourceReference);
  if (!week) return null;
  if (file === 'PRY 1 BASIC SCI IST TERM.doc') {
    return ['3', '8'].includes(week) ? planned.find(topic => plannedWeekIdentity(topic) === week) ?? null : null;
  }
  if (file === 'PRY 1 Civic 3rd term.doc') {
    return ['3', '4', '5', '6', '7', '8', '9', '10'].includes(week)
      ? planned.find(topic => plannedWeekIdentity(topic) === week) ?? null
      : null;
  }
  if (file === 'PRY 1 Basci tech. third term.doc') {
    return ['1', '2', '3', '5', '6', '8', '9'].includes(week)
      ? planned.find(topic => plannedWeekIdentity(topic) === week) ?? null
      : null;
  }
  return null;
}

/**
 * Build a no-write reconciliation plan for the five Primary 1 legacy source
 * files whose parsed source blocks exceed the live learner-addressable rows.
 *
 * Existing titles and topic IDs are preserved. Existing rows are updated only
 * to point at their exact source block and correct sequence position; new
 * source blocks become new topic rows. The caller must apply all temporary
 * order positions before final positions to avoid the unique ingestion index.
 */
export function planPrimary1LegacyTopicReconciliation(
  existingRows: Primary1ExistingLegacyTopic[],
  plannedRows: Primary1PlannedLegacyTopic[],
): Primary1LegacyReconciliationPlan {
  const updates: Primary1LegacyTopicUpdate[] = [];
  const inserts: Primary1LegacyTopicInsert[] = [];
  const matchedPlanned = new Set<Primary1PlannedLegacyTopic>();
  const matchedExisting = new Set<number>();

  for (const rule of SOURCE_RULES) {
    const bucketKey = key(rule.subject, rule.term, rule.file);
    const planned = plannedRows
      .filter(row => key(row.subjectName, row.termLabel, row.sourceFile) === bucketKey)
      .sort((a, b) => a.sequence - b.sequence);
    const existing = existingRows
      .filter(row => key(row.subjectName, row.termLabel, row.sourceFile) === bucketKey)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    if (planned.length !== rule.planned) {
      throw new Error(`Expected ${rule.planned} parsed source blocks for ${rule.file}; received ${planned.length}.`);
    }
    if (existing.length !== rule.existing) {
      throw new Error(`Expected ${rule.existing} existing learner topic rows for ${rule.file}; received ${existing.length}.`);
    }
    if (planned.some(row => row.sourceSha256 !== rule.sha256)) {
      throw new Error(`Source fingerprint mismatch for ${rule.file}; reconciliation is blocked.`);
    }
    if (planned.some(row => !row.title.trim() || row.sourceReference.trim().length < 100)) {
      throw new Error(`An empty or insubstantial source block was parsed from ${rule.file}; reconciliation is blocked.`);
    }
    const sequences = planned.map(row => row.sequence);
    if (new Set(sequences).size !== sequences.length || sequences.some((value, index) => value !== index + 1)) {
      throw new Error(`Source sequence for ${rule.file} must be unique and contiguous from 1.`);
    }

    for (const row of existing) {
      if (row.hasSummary || row.generatedAssessmentId || row.completionCount > 0 || row.lessonCacheCount > 0) {
        throw new Error(`Existing topic ${row.id} has learner history or cached delivery; manual preservation review is required before changing its source.`);
      }
      const match = findPlannedMatch(row, planned);
      if (!match || matchedPlanned.has(match)) {
        throw new Error(`Cannot uniquely map existing topic ${row.id} (${row.subjectName} / ${row.title}) to one source block in ${rule.file}.`);
      }
      matchedPlanned.add(match);
      matchedExisting.add(row.id);
      updates.push({
        id: row.id,
        subjectName: row.subjectName,
        termLabel: row.termLabel,
        sourceFile: row.sourceFile,
        previousOrderIndex: row.orderIndex,
        temporaryOrderIndex: 100000 + row.id,
        orderIndex: match.sequence,
        preservedTitle: row.title,
        sourceReference: match.sourceReference,
        matchedWeekLabel: match.weekLabel,
      });
    }

    for (const row of planned) {
      if (!matchedPlanned.has(row)) {
        inserts.push({
          subjectName: row.subjectName,
          termLabel: row.termLabel,
          sourceFile: row.sourceFile,
          sourceSha256: row.sourceSha256,
          orderIndex: row.sequence,
          weekLabel: row.weekLabel,
          title: row.title,
          sourceReference: row.sourceReference,
        });
      }
    }
  }

  const expectedExisting = SOURCE_RULES.reduce((sum, rule) => sum + rule.existing, 0);
  const expectedPlanned = SOURCE_RULES.reduce((sum, rule) => sum + rule.planned, 0);
  if (matchedExisting.size !== expectedExisting || updates.length !== expectedExisting) {
    throw new Error(`Only ${updates.length} of ${expectedExisting} existing rows were safely matched.`);
  }
  if (matchedPlanned.size + inserts.length !== expectedPlanned) {
    throw new Error('The reconciliation plan does not account for every source block exactly once.');
  }
  if (inserts.length !== 22 || expectedPlanned - expectedExisting !== 22) {
    throw new Error(`Expected exactly 22 new learner-addressable topics; plan contains ${inserts.length}.`);
  }

  return {
    updates,
    inserts,
    existingCount: expectedExisting,
    plannedCount: expectedPlanned,
    resultingCount: expectedPlanned,
  };
}
