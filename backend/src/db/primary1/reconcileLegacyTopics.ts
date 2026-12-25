import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pool, query } from '../pool.js';
import { extractText, parseTopics, type ParsedTopic } from '../ingestTopics.js';
import { applyPrimarySourceTextResolution, resolvePrimaryParsedTopic } from '../primaryCurriculumResolutions.js';
import { planPrimary1LegacyTopicReconciliation } from './legacyTopicReconciliation.js';
import type { Primary1PlannedLegacyTopic } from './legacyTopicReconciliation.js';

const SOURCE_FILES = [
  {
    basename: 'PRY 1 ENGLISH IST TERM(1).doc',
    suffix: '1st Term Basic 1/PRY 1 ENGLISH IST TERM(1).doc',
    subjectName: 'English Language',
    termLabel: '1st Term',
    sha256: '59761b3ee5c29a3cb3c0331873117ee0b889e4f3df26375ecb6680e658ddb0a7',
    expectedBlocks: 10,
  },
  {
    basename: 'PRY 1 BASIC SCI IST TERM.doc',
    suffix: '1st Term Basic 1/PRY 1 BASIC SCI IST TERM.doc',
    subjectName: 'Basic Science',
    termLabel: '1st Term',
    sha256: '71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219',
    expectedBlocks: 9,
  },
  {
    basename: 'PRY 1 CCA IST TERM.doc',
    suffix: '1st Term Basic 1/PRY 1 CCA IST TERM.doc',
    subjectName: 'Cultural & Creative Arts',
    termLabel: '1st Term',
    sha256: 'a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338',
    expectedBlocks: 5,
  },
  {
    basename: 'PRY 1 Civic 3rd term.doc',
    suffix: '3rd Term Basic 1/PRY 1 Civic 3rd term.doc',
    subjectName: 'Civic Education',
    termLabel: '3rd Term',
    sha256: 'a88d1973976b206379b0c147e53361993bac360ed6b0af56dd8fd7abd9a455d3',
    expectedBlocks: 10,
  },
  {
    basename: 'PRY 1 Basci tech. third term.doc',
    suffix: '3rd Term Basic 1/PRY 1 Basci tech. third term.doc',
    subjectName: 'Basic Technology',
    termLabel: '3rd Term',
    sha256: '7fd9e6b5fa0b85ceb3b8cc2df2bf8e7eff4b7d4beea86132c22d09cce318a351',
    expectedBlocks: 8,
  },
] as const;

function findExactSourceFile(root: string, suffix: string): string {
  const matches: string[] = [];
  const visit = (directory: string) => {
    for (const entry of readdirSync(directory).sort()) {
      const fullPath = join(directory, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) visit(fullPath);
      else {
        const relativePath = relative(root, fullPath).replace(/\\/g, '/');
        if (relativePath.endsWith(suffix)) matches.push(fullPath);
      }
    }
  };
  visit(root);
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one archive member ending in "${suffix}" under ${root}; found ${matches.length}.`);
  }
  return matches[0];
}

async function buildPlannedSourceRows(sourceRoot: string): Promise<Primary1PlannedLegacyTopic[]> {
  const planned: Primary1PlannedLegacyTopic[] = [];
  for (const source of SOURCE_FILES) {
    const filePath = findExactSourceFile(sourceRoot, source.suffix);
    const actualHash = createHash('sha256').update(readFileSync(filePath)).digest('hex');
    if (actualHash !== source.sha256) {
      throw new Error(`Source fingerprint mismatch for ${source.basename}: expected ${source.sha256}, received ${actualHash}.`);
    }

    // First-term English, Basic Science and CCA use their reviewed PDF text
    // overrides; Civic and Basic Technology use the exact original .doc text
    // plus the hash-guarded heading normalizations.
    const extracted = ['PRY 1 ENGLISH IST TERM(1).doc', 'PRY 1 BASIC SCI IST TERM.doc', 'PRY 1 CCA IST TERM.doc'].includes(source.basename)
      ? ''
      : await extractText(filePath);
    const resolvedText = applyPrimarySourceTextResolution(source.basename, extracted, actualHash);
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
        sourceSha256: actualHash,
        sequence: index + 1,
        weekLabel: topic.weekLabel,
        title: topic.title,
        sourceReference: topic.body,
      });
    });
  }
  return planned;
}

async function main() {
  const sourceRootArg = process.argv.find(arg => arg.startsWith('--source-root='));
  const outputArg = process.argv.find(arg => arg.startsWith('--out='));
  const sourceRoot = sourceRootArg?.slice('--source-root='.length);
  if (!sourceRoot) {
    throw new Error('Usage: npx tsx backend/src/db/primary1/reconcileLegacyTopics.ts --source-root=/path/to/extracted/Primary1/archive [--out=/path/to/plan.json]');
  }

  const plannedRows = await buildPlannedSourceRows(resolve(sourceRoot));
  const sourceFiles = SOURCE_FILES.map(source => source.basename);
  const { rows } = await query(
    `SELECT
       t.id,
       s.name AS subject_name,
       t.term_label,
       t.source_file,
       t.order_index,
       t.title,
       t.source_reference,
       (t.summary IS NOT NULL) AS has_summary,
       t.generated_assessment_id,
       (SELECT count(*) FROM topic_completions c WHERE c.topic_id=t.id) AS completion_count,
       (SELECT count(*) FROM curriculum_generated_lessons l WHERE l.topic_id=t.id) AS lesson_cache_count
     FROM topics t
     JOIN subjects s ON s.id=t.subject_id
     WHERE t.school_code='primary'
       AND t.class_name='Primary 1'
       AND t.source_file = ANY($1::text[])
       AND t.term_label IN ('1st Term','3rd Term')
     ORDER BY s.name, t.term_label, t.order_index`,
    [sourceFiles],
  );

  const existingRows = rows.map((row: any) => ({
    id: Number(row.id),
    subjectName: String(row.subject_name),
    termLabel: String(row.term_label),
    sourceFile: String(row.source_file),
    orderIndex: Number(row.order_index),
    title: String(row.title),
    sourceReference: String(row.source_reference ?? ''),
    hasSummary: Boolean(row.has_summary),
    generatedAssessmentId: row.generated_assessment_id == null ? null : String(row.generated_assessment_id),
    completionCount: Number(row.completion_count),
    lessonCacheCount: Number(row.lesson_cache_count),
  }));

  const plan = planPrimary1LegacyTopicReconciliation(existingRows, plannedRows);
  const summary: Record<string, unknown> = {
    mode: 'READ_ONLY_PLAN',
    productionWrites: false,
    sourceFiles: SOURCE_FILES.map(source => ({
      basename: source.basename,
      subject: source.subjectName,
      term: source.termLabel,
      expectedBlocks: source.expectedBlocks,
      sha256: source.sha256,
    })),
    existingRows: plan.existingCount,
    parsedSourceBlocks: plan.plannedCount,
    plannedExistingRowUpdates: plan.updates.length,
    plannedNewTopicInserts: plan.inserts.length,
    resultingRowsAcrossAffectedBuckets: plan.resultingCount,
    updates: plan.updates.map(row => ({
      id: row.id,
      subject: row.subjectName,
      sourceFile: row.sourceFile,
      previousOrderIndex: row.previousOrderIndex,
      nextOrderIndex: row.orderIndex,
      preservedTitle: row.preservedTitle,
      sourceWeek: row.matchedWeekLabel,
    })),
    inserts: plan.inserts.map(row => ({
      subject: row.subjectName,
      term: row.termLabel,
      sourceFile: row.sourceFile,
      orderIndex: row.orderIndex,
      sourceWeek: row.weekLabel,
      title: row.title,
    })),
  };

  if (outputArg) {
    const outputPath = resolve(outputArg.slice('--out='.length));
    writeFileSync(outputPath, JSON.stringify({ summary, plan }, null, 2) + '\n', 'utf8');
    summary.planFile = outputPath;
  }
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main()
    .catch(error => {
      process.stderr.write(`Primary 1 legacy reconciliation planning failed: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
