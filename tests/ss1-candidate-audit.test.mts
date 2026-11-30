import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function csv(p: string): Record<string, string>[] {
  const text = fs.readFileSync(p, 'utf8').replace(/\r/g, '');
  const rows: string[][] = []; let row: string[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [h, ...r] = rows.filter((x) => x.length > 1);
  return r.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i] ?? ''])));
}
const A = 'docs/curriculum/ss1-ss2-revised/audits';
const audit = csv(`${A}/SS1_CANDIDATE_ROW_AUDIT.csv`);
const summary = csv('docs/ss1/audit/REBUILD_20261129/subject_dryrun_summary.csv');
const set463 = audit.filter((r) => r.in_463_set === 'Y');
const norm = (s: string) => s.toLowerCase().replace(/^[\s\-–•\d.)(]+/, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

test('exactly 463 candidate rows, per-subject counts match the committed dry-run summary', () => {
  assert.equal(set463.length, 463);
  for (const s of summary.filter((x) => x.status.startsWith('READY_FOR_REVIEW'))) {
    assert.equal(set463.filter((r) => r.subject_slug === s.subject).length, Number(s.candidate_rows), s.subject);
  }
});

test('nothing is promoted; every row preserves original wording and source reference', () => {
  for (const r of audit) {
    assert.equal(r.promotion_state, 'NOT_PROMOTED');
    assert.ok(r.title_raw.length > 0 && r.source_member_raw.length > 0, `${r.subject_slug} #${r.order_index}`);
  }
});

test('match classes are valid; only Biology is assessable among the 463; others flagged NO_VERIFIED_REVISED_SOURCE', () => {
  for (const r of set463) {
    if (r.subject_slug === 'biology') assert.ok(['EXACT', 'PARTIAL', 'UNMATCHED'].includes(r.match_class));
    else { assert.equal(r.match_class, 'NO_VERIFIED_REVISED_SOURCE'); assert.equal(r.matched_topic, ''); }
  }
  assert.equal(set463.filter((r) => r.match_class === 'NO_VERIFIED_REVISED_SOURCE').length, 370);
});

test('EXACT matches are genuinely identical to a verified revised TOC topic with its official page', () => {
  const toc = csv('docs/curriculum/secondary/ss1/NERDC_SS1_BIOLOGY_TOC.csv');
  for (const r of audit.filter((x) => x.match_class === 'EXACT')) {
    const t = toc.find((x) => x.topic === r.matched_topic)!; assert.ok(t);
    assert.equal(norm(r.title_raw), norm(t.topic)); assert.equal(r.matched_official_page, t.official_page);
  }
  for (const r of audit.filter((x) => x.match_class === 'UNMATCHED')) assert.equal(r.matched_topic, '');
});

test('duplicate flags are consistent with normalised title within subject and term', () => {
  const key = (r: Record<string, string>) => `${r.subject_slug}|${r.term}|${norm(r.title_raw)}`;
  const counts = new Map<string, number>(); for (const r of audit) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
  for (const r of audit) assert.equal(r.duplicate_in_subject_term === 'Y', (counts.get(key(r)) ?? 0) > 1 && norm(r.title_raw) !== '');
});
