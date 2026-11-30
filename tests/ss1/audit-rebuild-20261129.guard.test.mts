// Guard for the SS1 read-only audit rebuild (docs/ss1/audit/REBUILD_20261129).
// Read-only: never writes, never connects to a database, never runs the importer.
//   node --import tsx --test tests/ss1/audit-rebuild-20261129.guard.test.mts
//
// What this guards:
//  1. Archive + registry identity (the facts the audit rests on) have not silently changed.
//  2. The committed audit evidence is internally consistent (row/blocker totals, ready set).
//  3. The audit never claims import approval, and commits no extracted source or plan JSON.
//  4. The audit's dry-run script cannot write (no --yes).
// What this does NOT do: it does not certify curriculum, owner approval, or production
// readiness. A passing dry-run is technical readiness only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';

const root = new URL('../../', import.meta.url);
const auditDir = new URL('docs/ss1/audit/REBUILD_20261129/', root);
const read = (u: URL) => readFileSync(u, 'utf8');
const sha = (b: Buffer | Uint8Array) => createHash('sha256').update(b).digest('hex');

const ARCHIVE_SHA256 = '024487129a86c3a89e55293b3ad71b0dfe8b8969ea55bbc64dbfdc17565c9a3e';
const ARCHIVE_BYTES = 35_828_550;
const PASSING = ['agricultural-science', 'biology', 'bookkeeping', 'catering-craft', 'french', 'literature', 'mathematics'];

function csv(name: string): Array<Record<string, string>> {
  const text = read(new URL(name, auditDir)).replace(/\r/g, '');
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

test('SS1 archive hash, size and member count are unchanged', () => {
  const bytes = readFileSync(new URL('docs/ss1/sources/SSS1-original.zip', root));
  assert.equal(bytes.length, ARCHIVE_BYTES);
  assert.equal(sha(bytes), ARCHIVE_SHA256);
});

test('all 61 archive members match the registry and the assignment manifest', async () => {
  const zip = await JSZip.loadAsync(readFileSync(new URL('docs/ss1/sources/SSS1-original.zip', root)));
  const members = Object.values(zip.files).filter(f => !f.dir);
  const registry: any[] = JSON.parse(read(new URL('backend/src/db/ss1/sourceRegistry.json', root)));
  assert.equal(members.length, 61);
  assert.equal(registry.length, 61);
  const names = new Set(members.map(m => m.name));
  const problems: string[] = [];
  for (const r of registry) {
    if (!names.has(r.archive_member)) { problems.push(`${r.source_id}: member missing`); continue; }
    const data = await zip.file(r.archive_member)!.async('nodebuffer');
    if (sha(data) !== r.sha256) problems.push(`${r.source_id}: sha256 differs`);
    if (String(data.length) !== String(r.bytes)) problems.push(`${r.source_id}: byte length differs`);
  }
  const registered = new Set(registry.map(r => r.archive_member));
  for (const n of names) if (!registered.has(n)) problems.push(`unregistered archive member ${n}`);
  assert.deepEqual(problems, []);
  const manifest = read(new URL('docs/ss1/IMPLEMENTATION_20261026/SOURCE_ASSIGNMENTS.csv', root)).trim().split('\n').slice(1);
  assert.equal(manifest.length, 61);
  for (const r of registry) assert(manifest.some(l => l.includes(r.source_id) && l.includes(r.sha256)), `${r.source_id} absent from SOURCE_ASSIGNMENTS.csv`);
});

test('committed audit evidence is internally consistent', () => {
  const subj = csv('subject_dryrun_summary.csv');
  assert.equal(subj.length, 21);
  assert.equal(subj.reduce((n, r) => n + Number(r.candidate_rows), 0), 1210);
  assert.equal(subj.reduce((n, r) => n + Number(r.blockers_total), 0), 1703);
  const ready = subj.filter(r => r.plan_ready === 'True' || r.plan_ready === 'true').map(r => r.subject).sort();
  assert.deepEqual(ready, [...PASSING].sort());
  assert.equal(ready.reduce((n, s) => n + Number(subj.find(r => r.subject === s)!.candidate_rows), 0), 463);
  for (const r of subj.filter(r => !PASSING.includes(r.subject))) assert(Number(r.blockers_total) > 0, `${r.subject} should be blocked`);
  const eng = subj.find(r => r.subject === 'english')!;
  assert.equal(eng.candidate_rows, '241');
  assert.equal(eng.blk_ASSET_NOT_APPROVED, '1');
  assert.equal(eng.blockers_total, '1');
  assert.equal(csv('blockers_by_subject.csv').length, 1703);
  assert.equal(csv('archive_member_check.csv').length, 61);
  for (const r of csv('archive_member_check.csv')) {
    assert.equal(r.in_archive, 'True'); assert.equal(r.sha_match, 'True'); assert.equal(r.bytes_match, 'True');
  }
});

test('the audit never marks any row as approved for import', () => {
  for (const r of csv('subject_dryrun_summary.csv')) {
    assert(r.approved_for_import.startsWith('NO'), `${r.subject}: approved_for_import must be NO`);
    assert(!/APPROVED_FOR_IMPORT/i.test(r.status), `${r.subject}: status must not claim import approval`);
  }
  const report = read(new URL('REPORT.md', auditDir));
  assert(/Rows cleared for production import:\s*\*\*0\*\*/.test(report), 'REPORT must state zero rows cleared for production import');
  assert(/does not (constitute|imply) (owner )?approval/i.test(report) || /not owner approval/i.test(report));
  assert(!/463 rows (are|were) (approved|imported)/i.test(report));
});

test('audit directory contains only documentation/evidence (no extracted sources or plan JSON)', () => {
  const walk = (dir: URL): string[] => readdirSync(dir).flatMap(n => {
    const u = new URL(n + (statSync(new URL(n, dir)).isDirectory() ? '/' : ''), dir);
    return statSync(u).isDirectory() ? walk(u) : [u.pathname];
  });
  const bad = walk(auditDir).filter(p => /\.(docx?|docm|xlsx?|zip|json)$/i.test(p));
  assert.deepEqual(bad, []);
});

test('the audit dry-run script is read-only and never passes --yes', () => {
  const script = read(new URL('run_dryruns.sh', auditDir));
  const code = script.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
  assert(!/--yes\b/.test(code));
  assert(/--ss1-reviewed/.test(code));
  assert(/env -i/.test(code), 'dry-runs must run with an empty environment (no DB credentials)');
  assert(existsSync(new URL('check_archive_registry.py', auditDir)));
});
