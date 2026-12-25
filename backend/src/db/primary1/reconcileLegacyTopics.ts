import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pool, query } from '../pool.js';
import {
  buildPrimary1PlannedLegacyTopics,
  PRIMARY1_ARCHIVE_SHA256,
  PRIMARY1_LEGACY_SOURCE_FILES,
  type Primary1ArchiveExtraction,
} from './legacySourceManifest.js';
import { planPrimary1LegacyTopicReconciliation, renderPrimary1LegacyReconciliationSql } from './legacyTopicReconciliation.js';

async function main() {
  const extractionArg = process.argv.find(arg => arg.startsWith('--extraction-json='));
  const outputArg = process.argv.find(arg => arg.startsWith('--out='));
  const sqlArg = process.argv.find(arg => arg.startsWith('--emit-sql='));
  const extractionPath = extractionArg?.slice('--extraction-json='.length);
  if (!extractionPath) {
    throw new Error('Usage: cd backend && npx tsx src/db/primary1/reconcileLegacyTopics.ts --extraction-json=/absolute/path/to/primary1-source-extraction.json [--out=/absolute/path/to/plan.json] [--emit-sql=/absolute/path/to/primary1-legacy-reconciliation.sql]');
  }

  const extraction = JSON.parse(readFileSync(resolve(extractionPath), 'utf8')) as Primary1ArchiveExtraction;
  const plannedRows = buildPrimary1PlannedLegacyTopics(extraction);
  const sourceFiles = PRIMARY1_LEGACY_SOURCE_FILES.map(source => source.basename);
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
       (SELECT count(*) FROM curriculum_generated_lessons l WHERE l.topic_id=t.id) AS lesson_cache_count,
       (SELECT count(*) FROM class_practice_sets p WHERE p.topic_id=t.id) AS practice_set_count,
       (SELECT count(*) FROM class_practice_attempts a WHERE a.topic_id=t.id) AS practice_attempt_count,
       (SELECT count(*) FROM class_practice_concept_performance c WHERE c.topic_id=t.id) AS concept_performance_count,
       (SELECT count(*) FROM class_practice_remediation_recommendations r WHERE r.topic_id=t.id) AS remediation_count,
       (SELECT count(*) FROM topic_assets a WHERE a.topic_id=t.id) AS topic_asset_count,
       (SELECT count(*) FROM question_bank_questions q WHERE q.topic_id=t.id) AS question_bank_count,
       (SELECT count(*) FROM topic_sequence_audit a WHERE a.topic_id=t.id) AS sequence_audit_count,
       (SELECT count(*) FROM nerdc_curriculum_topics n WHERE n.topic_id=t.id) AS nerdc_topic_count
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
    practiceSetCount: Number(row.practice_set_count),
    practiceAttemptCount: Number(row.practice_attempt_count),
    conceptPerformanceCount: Number(row.concept_performance_count),
    remediationCount: Number(row.remediation_count),
    topicAssetCount: Number(row.topic_asset_count),
    questionBankCount: Number(row.question_bank_count),
    sequenceAuditCount: Number(row.sequence_audit_count),
    nerdcTopicCount: Number(row.nerdc_topic_count),
  }));

  const plan = planPrimary1LegacyTopicReconciliation(existingRows, plannedRows);
  const summary: Record<string, unknown> = {
    mode: 'READ_ONLY_PLAN',
    productionWrites: false,
    sourceArchiveSha256: PRIMARY1_ARCHIVE_SHA256,
    sourceFiles: PRIMARY1_LEGACY_SOURCE_FILES.map(source => ({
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
  if (sqlArg) {
    const sqlPath = resolve(sqlArg.slice('--emit-sql='.length));
    const sourceHashComments = PRIMARY1_LEGACY_SOURCE_FILES
      .map(source => `-- Source document SHA256 (${source.basename}): ${source.sha256}`)
      .join('\\n');
    const sql = `-- Source archive SHA256: ${PRIMARY1_ARCHIVE_SHA256}\\n${sourceHashComments}\\n` + renderPrimary1LegacyReconciliationSql(plan, {
      schoolCode: 'primary',
      className: 'Primary 1',
      expectedClassRowsBefore: 220,
      expectedClassRowsAfter: 242,
    });
    writeFileSync(sqlPath, sql, 'utf8');
    summary.sqlFile = sqlPath;
    summary.sqlExecution = 'NOT_EXECUTED';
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
