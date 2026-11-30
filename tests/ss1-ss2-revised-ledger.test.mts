import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ledger = JSON.parse(fs.readFileSync('docs/curriculum/ss1-ss2-revised/REVISED_VERIFICATION_LEDGER.json', 'utf8'));
const parse = (p: string) => {
  const [h, ...rows] = fs.readFileSync(p, 'utf8').trim().split(/\r?\n/);
  const cols = h.split(',');
  return rows.map((r) => {
    const v = r.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((x) => x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
    return Object.fromEntries(cols.map((c, i) => [c, v[i]]));
  });
};
const fps = parse('docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv');
const SS2_REQUIRED = ['agricultural-science','biology','bookkeeping','catering-craft','chemistry','civic-education','commerce','data-processing','economics','english','financial-accounting','food-and-nutrition','french','further-mathematics','geography','government','literature','mathematics','physics','technical-drawing','yoruba'];
const FLAGS = ['source_discovered','source_fingerprint_verified','topics_extracted','topics_reviewed_approved','lesson_generation_path_verified','assessments_verified','student_access_verified'];

test('SS2 ledger covers all 21 required subjects and all three terms', () => {
  const slugs = new Set(ledger.SS2.map((e: any) => e.subject_slug));
  for (const s of SS2_REQUIRED) assert.ok(slugs.has(s), `missing ${s}`);
  for (const e of ledger.SS2) assert.deepEqual(e.terms, ['T1', 'T2', 'T3']);
});

test('no duplicate subject entries per class', () => {
  for (const c of ['SS1', 'SS2']) {
    const s = ledger[c].map((e: any) => e.subject_slug);
    assert.equal(new Set(s).size, s.length, `${c} duplicates`);
  }
});

test('verified entries match fingerprint registry exactly (url, bytes, sha256)', () => {
  for (const c of ['SS1', 'SS2']) for (const e of ledger[c]) {
    if (!e.source_fingerprint_verified) continue;
    const f = fps.find((r: any) => r.source_id === e.revised_source_id);
    assert.ok(f, `no fingerprint for ${e.revised_source_id}`);
    assert.equal(f.sha256, e.sha256); assert.equal(Number(f.bytes), e.bytes); assert.equal(f.source_url, e.source_url);
    assert.match(e.sha256, /^[0-9a-f]{64}$/);
  }
});

test('revised edition and class path are consistent for verified sources', () => {
  for (const c of ['SS1', 'SS2']) for (const e of ledger[c]) {
    if (!e.source_fingerprint_verified) continue;
    assert.equal(e.edition, 'October 2025');
    assert.ok(e.source_url.includes(`/sss_${c === 'SS1' ? 1 : 2}/necurrdc/`), `${e.revised_source_id} wrong class path`);
  }
});

test('TOC rows: hash, edition, numeric pages, no duplicate topics', () => {
  for (const e of [...ledger.SS1, ...ledger.SS2].filter((x: any) => x.source_fingerprint_verified)) {
    const cls = e.revised_source_id.slice(0, 3).toLowerCase();
    const name = e.revised_source_id.slice(4);
    const file = name === 'ENGLISH' ? 'ENGLISH_LANGUAGE' : name;
    const rows = parse(`docs/curriculum/secondary/${cls}/NERDC_${cls.toUpperCase()}_${file}_TOC.csv`);
    assert.equal(rows.length, e.topic_count);
    const keys = new Set<string>();
    for (const r of rows as any[]) {
      assert.equal(r.binary_sha256, e.sha256); assert.equal(r.edition, e.edition);
      assert.match(r.official_page, /^\d+$/); assert.ok(r.learning_outcome.length > 0);
      const k = `${r.theme}|${r.topic}`; assert.ok(!keys.has(k), `dup ${k}`); keys.add(k);
    }
  }
});

test('honesty: later stages never true without earlier ones; none approved without evidence', () => {
  for (const c of ['SS1', 'SS2']) for (const e of ledger[c]) {
    for (let i = 1; i < FLAGS.length; i++) if (e[FLAGS[i]]) assert.ok(e[FLAGS[i - 1]], `${c}/${e.subject_slug} ${FLAGS[i]} without ${FLAGS[i - 1]}`);
    assert.equal(e.topics_reviewed_approved, false, `${c}/${e.subject_slug} approved without review evidence`);
    assert.equal(e.student_access_verified, false);
  }
});

test('subject-specific review requirements are recorded and unresolved', () => {
  for (const c of ['SS1', 'SS2']) {
    const bio = ledger[c].find((e: any) => e.subject_slug === 'biology');
    const ag = ledger[c].find((e: any) => e.subject_slug === 'agricultural-science');
    if (bio) assert.ok(bio.review_requirements.includes('BIOLOGY_LAB_SAFETY_REVIEW_PENDING'));
    if (ag) assert.ok(ag.review_requirements.includes('AGRIC_TECHNICAL_VETERINARY_SIGNOFF_PENDING'));
  }
});

test('no legacy substitution: unverified subjects carry no source fields', () => {
  for (const c of ['SS1', 'SS2']) for (const e of ledger[c]) if (!e.source_fingerprint_verified) {
    assert.equal(e.sha256, undefined); assert.equal(e.revised_source_id, null);
  }
});
