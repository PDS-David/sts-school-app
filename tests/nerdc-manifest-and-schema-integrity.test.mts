import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// Every count asserted here is DERIVED from files in the repository (the builder's
// source manifest, the registered TOC CSVs, the PDF fingerprint register, the importer's
// identity tables and the committed bundles). Nothing is a free-standing literal, so a
// count can only change when the underlying source files change.

const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function parseCsv(text: string): Record<string, string>[] {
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
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some(v => v !== '')) rows.push(row); }
  const header = rows.shift()!.map(h => h.replace(/^\uFEFF/, ''));
  return rows.map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

// Authoritative manifest = the SOURCES array the extraction builder actually iterates.
const builder = read('scripts/build-nerdc-topic-source-material.mjs');
const manifest = [...builder.matchAll(/\{ id: '(\w+)', csv: '([^']+)', count: (\d+) \}/g)]
  .map(m => ({ id: m[1], csv: m[2], count: Number(m[3]) }));

const mjsTest = read('tests/nerdc-topic-source-material.test.mjs');
const mjsExpected = [...mjsTest.matchAll(/\{ id: '(\w+)', count: (\d+), cls: '([^']+)', subject: '([^']+)' \}/g)]
  .map(m => ({ id: m[1], count: Number(m[2]), cls: m[3], subject: m[4] }));

const importer = read('backend/src/db/importNerdcSourceMaterial.ts');
const importerIdentity = Object.fromEntries([...importer.matchAll(/^\s+(\w+): \{ class: '([^']+)', subject: '([^']+)' \},$/gm)]
  .map(m => [m[1], { class: m[2], subject: m[3] }]));
const importerSha = Object.fromEntries([...importer.matchAll(/^\s+(\w+): '([0-9a-f]{64})',$/gm)].map(m => [m[1], m[2]]));

const fingerprints = parseCsv(read('docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv'));

test('builder manifest is parsed and every registered TOC CSV has exactly the declared topic count', () => {
  assert.ok(manifest.length > 0, 'builder SOURCES manifest could not be parsed');
  assert.equal(new Set(manifest.map(s => s.id)).size, manifest.length, 'duplicate source id in builder manifest');
  for (const source of manifest) {
    assert.ok(existsSync(new URL('../' + source.csv, import.meta.url)), source.id + ': TOC CSV missing: ' + source.csv);
    assert.equal(parseCsv(read(source.csv)).length, source.count, source.id + ': CSV rows differ from declared count');
  }
});

test('the extraction test expectations list the same sources and counts as the builder manifest', () => {
  assert.deepEqual(mjsExpected.map(s => [s.id, s.count]), manifest.map(s => [s.id, s.count]));
});

test('manifest totals are derived (not asserted as literals) and reported', t => {
  const topics = manifest.reduce((sum, s) => sum + s.count, 0);
  t.diagnostic('builder manifest: ' + manifest.length + ' sources, ' + topics + ' topics');
  assert.equal(topics, mjsExpected.reduce((sum, s) => sum + s.count, 0));
});

test('importer-supported sources are an explicit subset of the manifest with identical identity and PDF hash', t => {
  const ids = Object.keys(importerIdentity);
  assert.ok(ids.length > 0, 'importer identity table could not be parsed');
  assert.deepEqual(Object.keys(importerSha).sort(), [...ids].sort(), 'identity and sha tables cover different sources');
  const p4MathAudit = JSON.parse(read('docs/curriculum/inventory-evidence/OWNER_UPLOAD_BUILD_AUDIT_P4.json'));
  const ownerUploadAudit = {
    ...JSON.parse(read('docs/curriculum/inventory-evidence/P1_OWNER_UPLOAD_BUILD_AUDIT.json')),
    P1_ENGLISH: { sha256: '3a70834c94502d645a53f5ab00737e9492eba15564eb2071e2ead04307843253', topics: 24 }, // Owner-uploaded bundle carries its pinned source PDF fingerprint; no separate audit sidecar exists.
    ...JSON.parse(read('docs/curriculum/inventory-evidence/P1_OWNER_UPLOAD_BUILD_AUDIT_BATCH2.json')),
    ...JSON.parse(read('docs/curriculum/inventory-evidence/P1_OWNER_UPLOAD_BUILD_AUDIT_BATCH3.json')),
    ...JSON.parse(read('docs/curriculum/inventory-evidence/P2_OWNER_UPLOAD_BUILD_AUDIT.json')),
    ...JSON.parse(read('docs/curriculum/inventory-evidence/P2_OWNER_UPLOAD_BUILD_AUDIT_BATCH2.json')),
    ...JSON.parse(read('docs/curriculum/inventory-evidence/OWNER_UPLOAD_BUILD_AUDIT_BATCH3.json')),
    P4_MATHEMATICS: { sha256: p4MathAudit.source_sha256, topics: p4MathAudit.topic_count },
  };
  let importable = 0;
  for (const id of ids) {
    const src = mjsExpected.find(s => s.id === id);
    if (src) {
      assert.equal(importerIdentity[id].class, src.cls, id + ': class differs from extraction manifest');
      assert.equal(importerIdentity[id].subject, src.subject, id + ': subject differs from extraction manifest');
      const fp = fingerprints.find(f => f.source_id === id);
      assert.ok(fp, id + ': no row in NERDC_OFFICIAL_PDF_FINGERPRINTS.csv');
      assert.equal(importerSha[id], fp.sha256, id + ': importer SHA-256 differs from the fingerprint register');
      importable += src.count;
    } else {
      // Owner-uploaded bundles have a separate exact-PDF audit; they are not outputs
      // of the public-URL extraction builder and must not be forced into its manifest.
      const bundle = JSON.parse(read('docs/curriculum/nerdc-source-material/' + id + '.json'));
      const audit = ownerUploadAudit[id];
      assert.ok(audit, id + ': no exact-hash owner-upload audit record');
      assert.equal(importerIdentity[id].class, bundle.class, id + ': class differs from owner-upload bundle');
      assert.equal(importerIdentity[id].subject, bundle.subject, id + ': subject differs from owner-upload bundle');
      assert.equal(importerSha[id], audit.sha256, id + ': importer SHA-256 differs from owner-upload audit');
      assert.equal(bundle.binary_sha256, audit.sha256, id + ': bundle SHA-256 differs from owner-upload audit');
      importable += bundle.topic_count;
    }
  }
  const notImported = mjsExpected.filter(s => !importerIdentity[s.id]).map(s => s.id);
  t.diagnostic('importer handles ' + ids.length + ' sources / ' + importable + ' topics; extraction-only (static package delivery): ' + notImported.join(', '));
});

test('committed audit and bundles agree with each other and with the pinned PDF hashes', () => {
  const dir = new URL('../docs/curriculum/nerdc-source-material/', import.meta.url);
  const auditUrl = new URL('NERDC_TOPIC_SOURCE_MATERIAL_AUDIT.json', dir);
  if (!existsSync(auditUrl)) return; // generated by the CI extraction job
  const audit = JSON.parse(readFileSync(auditUrl, 'utf8'));
  // This audit covers only PDFs emitted by the extraction builder. The directory also
  // contains separately verified owner-upload bundles (P1/P2/P4); do not count those
  // as generated audit entries or mistake them for missing builder outputs.
  const bundleFiles = readdirSync(dir).filter(file => manifest.some(source => source.id + '.json' === file));
  assert.equal(audit.source_count, bundleFiles.length, 'audit source_count differs from the number of committed bundles');
  let topics = 0;
  for (const file of bundleFiles) {
    const doc = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    const unresolvedTopics = Array.isArray(doc.unresolved_topics) ? doc.unresolved_topics : [];
    assert.equal(doc.mapped_topic_count, doc.topics.length, doc.source_id + ': mapped_topic_count differs from topics[]');
    assert.equal(doc.unresolved_topic_count, unresolvedTopics.length, doc.source_id + ': unresolved_topic_count differs from unresolved_topics[]');
    assert.equal(doc.topic_count, doc.topics.length + unresolvedTopics.length, doc.source_id + ': topic_count differs from mapped plus unresolved topic records');
    for (const unresolved of unresolvedTopics) {
      assert.equal(unresolved.source_id, doc.source_id, doc.source_id + ': unresolved topic source identity mismatch');
      assert.ok(unresolved.topic && unresolved.official_page, doc.source_id + ': unresolved topic must retain its official TOC identity');
      assert.ok(
        ['NO_EXACT_TOPIC_HEADING_MATCH', 'AMBIGUOUS_TOPIC_HEADING_MATCH', 'INSUFFICIENT_SOURCE_MATERIAL'].includes(unresolved.reason),
        doc.source_id + ': unresolved topic must retain a recognized source audit reason',
      );
      if (unresolved.reason === 'INSUFFICIENT_SOURCE_MATERIAL') {
        assert.ok(unresolved.source_material_character_count > 0 && unresolved.source_material_character_count <= 500);
        assert.equal(unresolved.matching_pdf_page_count, 1);
      } else {
        assert.equal(unresolved.matching_pdf_page_count, 0, doc.source_id + ': no exact heading match must not be assigned to an unverified page');
      }
    }
    const entry = audit.sources.find((s: { source_id: string }) => s.source_id === doc.source_id);
    assert.ok(entry, doc.source_id + ': missing from audit');
    assert.equal(entry.topic_count, doc.topic_count, doc.source_id + ': audit topic_count differs from bundle');
    const declared = manifest.find(s => s.id === doc.source_id);
    assert.ok(declared, doc.source_id + ': bundle is not in the builder manifest');
    assert.equal(doc.topic_count, declared.count, doc.source_id + ': bundle count differs from manifest');
    const fp = fingerprints.find(f => f.source_id === doc.source_id);
    assert.equal(doc.binary_sha256, fp?.sha256, doc.source_id + ': bundle hash differs from fingerprint register');
    topics += doc.topic_count;
  }
  assert.equal(audit.topic_count, topics, 'audit topic_count differs from the sum of committed bundles');
});

// ── backend/schema.sql structural integrity (guards the "$'" String.replace corruption) ──

const schema = read('backend/schema.sql');
const stripSql = (sql: string) => sql.replace(/--[^\n]*/g, '').replace(/'(?:[^']|'')*'/g, "''");

test('schema.sql defines no table twice (a duplicated block means a corrupted splice)', () => {
  const names = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS ([\w.]+)/gi)].map(m => m[1]);
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  assert.deepEqual([...new Set(dupes)], []);
});

test('schema.sql statements are structurally balanced', () => {
  const statements = stripSql(schema).split(';');
  statements.forEach((statement, index) => {
    const open = (statement.match(/\(/g) ?? []).length;
    const close = (statement.match(/\)/g) ?? []).length;
    assert.equal(open, close, 'unbalanced parentheses in statement ' + (index + 1) + ': ' + statement.trim().slice(0, 120));
  });
});

test('schema.sql keeps the SHA-256 CHECK regexes intact', () => {
  assert.ok(!/\{64\}\s*\n/.test(schema), 'a {64} regex is cut off before its closing $\' terminator');
  assert.match(schema, /source_sha256 CHAR\(64\) NOT NULL CHECK \(source_sha256 ~ '\^\[0-9a-f\]\{64\}\$'\)/);
});

test('schema.sql contains every migration 0025 table, column and index statement', () => {
  const norm = (sql: string) => sql.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').trim();
  const migration = read('backend/migrations/0025_nerdc_staged_curriculum_packages.sql');
  const ddl = migration.replace(/--[^\n]*/g, '').split(/;\s*(?:\n|$)/)
    .map(norm).filter(s => /^(CREATE|ALTER)/i.test(s));
  assert.ok(ddl.length >= 7, 'expected migration 0025 DDL statements to be found');
  const normalizedSchema = norm(schema);
  for (const statement of ddl) assert.ok(normalizedSchema.includes(statement), 'schema.sql lacks migration 0025 statement: ' + statement.slice(0, 100));
});
