import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pool } from '../pool.js';

type Row = Record<string, string>;
function parseCsv(text: string): Row[] {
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

async function main() {
  const root = process.cwd();
  const crosswalkPath = resolve(root, 'docs/curriculum/primary5/P5_LIVE_TOPIC_SOURCE_CROSSWALK_20261225.csv');
  const sourcesPath = resolve(root, 'docs/curriculum/primary5/P5_SOURCE_RECONCILIATION_20261225.csv');
  const gapsPath = resolve(root, 'docs/curriculum/primary5/P5_SOURCE_GAPS_20261225.csv');
  const expected = parseCsv(readFileSync(crosswalkPath, 'utf8'));
  const sources = parseCsv(readFileSync(sourcesPath, 'utf8'));
  const gaps = parseCsv(readFileSync(gapsPath, 'utf8'));
  if (expected.length !== 214 || new Set(expected.map(row => row.id)).size !== 214 ||
      expected.some(row => row.class_name !== 'Primary 5' || row.subject_mapping !== 'EXACT_SUBJECT_LABEL' ||
        !/^[a-f0-9]{64}$/.test(row.source_sha256) || row.source_reference_present !== 'true')) {
    throw new Error('P5 crosswalk failed its 214-row/source-provenance contract.');
  }
  if (sources.length !== 26 || gaps.length !== 7) throw new Error('P5 source bucket or gap register count changed unexpectedly.');
  const buckets = new Map<string, number>();
  for (const row of expected) {
    const key = [row.subject, row.term_label, row.source_file, row.source_sha256].join('|');
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  for (const [key, count] of buckets) {
    const [subject, term, basename, sha] = key.split('|');
    const source = sources.find(row => row.subject === subject && row.term === term && row.basename === basename && row.sha256 === sha);
    if (!source || Number(source.live_topic_count) !== count || source.disposition !== 'LIVE_CANONICAL_SOURCE') {
      throw new Error('P5 source bucket does not reconcile: ' + key);
    }
  }
  const client = await pool.connect();
  let open = false;
  let actual: Array<Record<string, unknown>> = [];
  let database = '';
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    open = true;
    database = String((await client.query('SELECT current_database() AS name')).rows[0]?.name ?? '');
    if (process.env.NODE_ENV === 'production') {
      if (database !== 'sts_school_db_2') throw new Error('Connected production database is not sts_school_db_2.');
      if (!/(?:[?&])sslmode=require(?:&|$)/i.test(process.env.DATABASE_URL ?? '')) {
        throw new Error('Production P5 verification requires sslmode=require.');
      }
    }
    const result = await client.query(`
      SELECT t.id::text AS id, t.class_name, s.name AS subject, t.term_label,
        t.order_index, t.title, t.source_file,
        (t.source_reference IS NOT NULL AND btrim(t.source_reference) <> '') AS source_reference_present,
        char_length(t.source_reference) AS source_reference_characters,
        (t.term_id IS NOT NULL) AS normalized_term_fk_present,
        (t.description IS NOT NULL AND btrim(t.description) <> '') AS description_present,
        (t.summary IS NOT NULL AND btrim(t.summary) <> '') AS summary_present
      FROM topics t JOIN subjects s ON s.id=t.subject_id
      WHERE t.school_code='primary' AND t.class_name='Primary 5'
      ORDER BY t.id
    `);
    actual = result.rows as Array<Record<string, unknown>>;
    await client.query('COMMIT'); open = false;
  } catch (error) {
    if (open) await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }

  const actualById = new Map(actual.map(row => [String(row.id), row]));
  const expectedIds = new Set(expected.map(row => row.id));
  const mismatches: Array<Record<string, unknown>> = [];
  for (const row of expected) {
    const live = actualById.get(row.id);
    if (!live) { mismatches.push({ id: row.id, reason: 'missing_live_topic' }); continue; }
    const checks: Array<[string, unknown, unknown]> = [
      ['class_name', row.class_name, live.class_name],
      ['subject', row.subject, live.subject],
      ['term_label', row.term_label, live.term_label],
      ['order_index', Number(row.order_index), Number(live.order_index)],
      ['title', row.title, live.title],
      ['source_file', row.source_file, live.source_file],
      ['source_reference_present', truth(row.source_reference_present), live.source_reference_present],
      ['source_reference_characters', Number(row.source_reference_characters), Number(live.source_reference_characters)],
      ['normalized_term_fk_present', truth(row.normalized_term_fk_present), live.normalized_term_fk_present],
      ['description_present', truth(row.description_present), live.description_present],
      ['summary_present', truth(row.summary_present), live.summary_present],
    ];
    const differences = checks.filter(([, expectedValue, actualValue]) => expectedValue !== actualValue)
      .map(([field, expectedValue, actualValue]) => ({ field, expected: expectedValue, actual: actualValue }));
    if (differences.length) mismatches.push({ id: row.id, differences });
  }
  const extras = actual.filter(row => !expectedIds.has(String(row.id))).map(row => String(row.id));
  const report = {
    schemaVersion: 1, generatedAt: new Date().toISOString(), database,
    className: 'Primary 5', expectedRows: expected.length, actualRows: actual.length,
    sourceBuckets: sources.length, sourceGaps: gaps.length,
    shortSourceReferences: expected.filter(row => Number(row.source_reference_characters) < 60).map(row => ({
      id: row.id, subject: row.subject, term: row.term_label, title: row.title,
      characters: Number(row.source_reference_characters), disposition: row.id === '197' ? 'retained_topic_outline' : 'withheld_heading_only',
    })),
    mismatches, extraTopicIds: extras, productionWrites: false,
  };
  const reportArg = process.argv.find(value => value.startsWith('--report='));
  if (reportArg) writeFileSync(resolve(reportArg.slice('--report='.length)), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (mismatches.length || extras.length || actual.length !== expected.length) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
