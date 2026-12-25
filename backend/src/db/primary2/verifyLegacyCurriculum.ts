import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pool } from '../pool.js';

type CsvRow = Record<string, string>;

function parseCsv(text: string): CsvRow[] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some(value => value !== '')) rows.push(row); }
  const header = rows.shift()?.map(value => value.replace(/^\uFEFF/, '')) ?? [];
  return rows.map(values => Object.fromEntries(header.map((name, index) => [name, values[index] ?? ''])));
}

const truth = (value: string) => value.trim().toLowerCase() === 'true';
const sourceBucketKey = (row: CsvRow) => [
  row.live_subject, row.term_label, row.live_source_file, row.master_manifest_source_sha256,
].join('|');

async function main() {
  const root = process.cwd();
  const crosswalkPath = resolve(root, 'docs/curriculum/primary2/P2_LIVE_TOPIC_SOURCE_CROSSWALK_20261225.csv');
  const reconciliationPath = resolve(root, 'docs/curriculum/primary2/P2_LEGACY_SOURCE_RECONCILIATION_20261225.csv');
  const gapsPath = resolve(root, 'docs/curriculum/primary2/P2_LEGACY_SOURCE_GAPS_20261225.csv');
  const inventoryPath = resolve(root, 'docs/curriculum/primary1-6/PRIMARY1_6_SOURCE_INVENTORY.json');
  const reportArg = process.argv.find(value => value.startsWith('--report='));
  const reportPath = reportArg ? resolve(reportArg.slice('--report='.length)) : undefined;

  const expected = parseCsv(readFileSync(crosswalkPath, 'utf8'));
  const reconciliation = parseCsv(readFileSync(reconciliationPath, 'utf8'));
  const gaps = parseCsv(readFileSync(gapsPath, 'utf8'));
  const sourceInventory = JSON.parse(readFileSync(inventoryPath, 'utf8')) as { crossClassDuplicateGroups: Array<{ status: string; files: Array<{ class: string }> }> };
  if (expected.length !== 261 || expected.some(row => row.class_name !== 'Primary 2')) {
    throw new Error('P2 crosswalk must contain exactly 261 Primary 2 topic rows.');
  }
  if (new Set(expected.map(row => row.live_topic_id)).size !== 261) {
    throw new Error('P2 crosswalk contains duplicate live topic IDs.');
  }
  if (reconciliation.length !== 49 || gaps.length !== 4) {
    throw new Error('P2 source reconciliation/gap registers have unexpected row counts.');
  }

  const canonicalSources = new Map(
    reconciliation
      .filter(row => row.source_disposition === 'LIVE_CANONICAL_SOURCE')
      .map(row => [[row.subject, row.term, row.basename, row.sha256].join('|'), row]),
  );
  const bucketCounts = new Map<string, number>();
  for (const row of expected) {
    if (row.source_file_match !== 'EXACT_CLASS_TERM_FILENAME' || row.subject_mapping !== 'EXACT_SUBJECT_LABEL') {
      throw new Error('P2 crosswalk contains a non-exact source/subject mapping for topic ID ' + row.live_topic_id);
    }
    const key = sourceBucketKey(row);
    bucketCounts.set(key, (bucketCounts.get(key) ?? 0) + 1);
  }
  if (bucketCounts.size !== 30 || canonicalSources.size !== 30) {
    throw new Error('Expected exactly 30 canonical P2 source buckets.');
  }

  const shortSourceReferences = expected
    .filter(row => Number(row.source_reference_characters) < 60)
    .map(row => ({
      topicId: row.live_topic_id,
      subject: row.live_subject,
      term: row.term_label,
      order: Number(row.order_index),
      title: row.topic_title,
      sourceFile: row.live_source_file,
      characters: Number(row.source_reference_characters),
    }));
  if (shortSourceReferences.length !== 15) {
    throw new Error('Expected 15 short P2 source references for explicit review.');
  }
  const crossClassDuplicateOwnerDecisions = sourceInventory.crossClassDuplicateGroups.filter(group =>
    group.status === 'OWNER_DECISION_REQUIRED' && group.files.some(file => file.class === 'Primary 2')
  );
  if (crossClassDuplicateOwnerDecisions.length !== 2) {
    throw new Error('Expected the two documented P2 cross-class duplicate owner decisions to remain unresolved.');
  }
  const p6LabelledSocialRows = shortSourceReferences.filter(row =>
    row.subject === 'Social Studies' && row.sourceFile === 'SOS PRIMARY 2 THIRD TERM.docx'
  );
  if (p6LabelledSocialRows.length !== 4) {
    throw new Error('Expected four short P2 Social Studies rows in the P6-labelled duplicate source stream.');
  }
  for (const [key, count] of bucketCounts) {
    const source = canonicalSources.get(key);
    if (!source || Number(source.live_topic_count) !== count) {
      throw new Error('P2 source bucket does not reconcile to its source manifest: ' + key);
    }
  }

  const client = await pool.connect();
  let transactionOpen = false;
  let dbName = '';
  let actual: Array<Record<string, unknown>> = [];
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    transactionOpen = true;
    const db = await client.query('SELECT current_database() AS name');
    dbName = String(db.rows[0]?.name ?? '');
    if (process.env.NODE_ENV === 'production') {
      if (dbName !== 'sts_school_db_2') throw new Error('Connected production database is not sts_school_db_2.');
      if (!/(?:[?&])sslmode=require(?:&|$)/i.test(process.env.DATABASE_URL ?? '')) {
        throw new Error('Production P2 preflight requires sslmode=require.');
      }
    }
    const result = await client.query(
      `SELECT
         t.id AS live_topic_id,
         t.class_name,
         s.name AS live_subject,
         t.term_label,
         t.order_index,
         t.title AS topic_title,
         t.source_file AS live_source_file,
         (t.source_reference IS NOT NULL AND btrim(t.source_reference) <> '') AS source_reference_present,
         char_length(t.source_reference) AS source_reference_characters,
         (t.term_id IS NOT NULL) AS normalized_term_fk_present,
         (t.description IS NOT NULL AND btrim(t.description) <> '') AS description_present,
         (t.summary IS NOT NULL AND btrim(t.summary) <> '') AS summary_present
       FROM topics t
       JOIN subjects s ON s.id = t.subject_id
       WHERE t.school_code = 'primary' AND t.class_name = 'Primary 2'
       ORDER BY t.id`,
    );
    actual = result.rows as Array<Record<string, unknown>>;
    await client.query('COMMIT');
    transactionOpen = false;
  } catch (error) {
    if (transactionOpen) await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  const expectedById = new Map(expected.map(row => [row.live_topic_id, row]));
  const actualById = new Map(actual.map(row => [String(row.live_topic_id), row]));
  const mismatches: Array<Record<string, unknown>> = [];
  for (const row of expected) {
    const current = actualById.get(row.live_topic_id);
    if (!current) {
      mismatches.push({ topicId: row.live_topic_id, reason: 'missing_live_topic' });
      continue;
    }
    const checks: Array<[string, unknown, unknown]> = [
      ['class_name', row.class_name, current.class_name],
      ['live_subject', row.live_subject, current.live_subject],
      ['term_label', row.term_label, current.term_label],
      ['order_index', Number(row.order_index), Number(current.order_index)],
      ['topic_title', row.topic_title, current.topic_title],
      ['live_source_file', row.live_source_file, current.live_source_file],
      ['source_reference_present', truth(row.source_reference_present), current.source_reference_present],
      ['source_reference_characters', Number(row.source_reference_characters), Number(current.source_reference_characters)],
      ['normalized_term_fk_present', truth(row.normalized_term_fk_present), current.normalized_term_fk_present],
      ['description_present', truth(row.description_present), current.description_present],
      ['summary_present', truth(row.summary_present), current.summary_present],
    ];
    const differences = checks.filter(([, expectedValue, actualValue]) => expectedValue !== actualValue)
      .map(([field, expectedValue, actualValue]) => ({ field, expected: expectedValue, actual: actualValue }));
    if (differences.length) mismatches.push({ topicId: row.live_topic_id, differences });
  }
  const extraIds = actual.filter(row => !expectedById.has(String(row.live_topic_id))).map(row => String(row.live_topic_id));
  if (actual.length !== expected.length) {
    mismatches.push({ reason: 'row_count_mismatch', expected: expected.length, actual: actual.length });
  }
  if (extraIds.length) mismatches.push({ reason: 'unexpected_live_topic_ids', ids: extraIds });

  const termCounts: Record<string, number> = {};
  for (const row of expected) termCounts[row.term_label] = (termCounts[row.term_label] ?? 0) + 1;
  const report = {
    mode: 'READ_ONLY_VERIFICATION',
    productionWrites: false,
    database: dbName,
    className: 'Primary 2',
    expectedRows: expected.length,
    actualRows: actual.length,
    matchedRows: expected.length - mismatches.filter(row => row.topicId).length,
    sourceBuckets: bucketCounts.size,
    termCounts,
    shortSourceReferenceCount: shortSourceReferences.length,
    shortSourceReferences,
    crossClassDuplicateOwnerDecisionCount: crossClassDuplicateOwnerDecisions.length,
    crossClassDuplicateOwnerDecisions,
    p6LabelledSocialRows,
    withheldFromP2StudentDelivery: p6LabelledSocialRows.length,
    expectedStudentVisibleLegacyRows: expected.length - p6LabelledSocialRows.length,
    mvpScope: 'P2_LEGACY_STUDENT_DELIVERY',
    mvpReady: mismatches.length === 0 && p6LabelledSocialRows.length === 4,
    fullSourceCoverage: Number(gaps.length) === 0,
    sourceMemberRecords: reconciliation.length,
    canonicalSourceBuckets: canonicalSources.size,
    sourceGaps: gaps.map(row => ({ subject: row.subject, term: row.term, status: row.status })),
    mismatches,
    extraLiveTopicIds: extraIds,
    status: mismatches.length ? 'FAIL' : 'MVP_READY_WITH_DISCLOSED_SOURCE_GAPS',
    productionReady: false,
  };
  const rendered = JSON.stringify(report, null, 2) + '\n';
  if (reportPath) writeFileSync(reportPath, rendered, 'utf8');
  process.stdout.write(rendered);
  if (mismatches.length) process.exitCode = 1;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main()
    .catch(error => {
      process.stderr.write('Primary 2 live curriculum verification failed: ' + (error instanceof Error ? error.message : String(error)) + '\n');
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
