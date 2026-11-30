import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const D = 'docs/curriculum/ss1-ss2-revised';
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
const CAT = {
  core: ['English Language', 'General Mathematics', 'Citizenship and Heritage Studies', 'Digital Technologies', 'Trades'],
  science: ['Further Mathematics', 'Biology', 'Chemistry', 'Physics', 'Agriculture Science', 'Physical Education', 'Health Education', 'Food & Nutrition', 'Geography', 'Technical Drawing'],
  humanities: ['Nigerian History', 'Government', 'CRS', 'Islamic Studies', 'Hausa', 'Igbo', 'Yoruba', 'French', 'Arabic', 'Visual Arts', 'Music', 'Literature-in-English', 'Home Management', 'Catering Craft'],
  business: ['Financial Accounting', 'Commerce', 'Marketing', 'Economics'],
};
const ALL = Object.values(CAT).flat();
const fps = csv('docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv');
const reg = { SS1: csv(`${D}/registers/SS1_SUBJECT_TERM_REGISTER.csv`), SS2: csv(`${D}/registers/SS2_SUBJECT_TERM_REGISTER.csv`) };
const SS2_PENDING = ['agricultural-science', 'biology', 'chemistry', 'civic-education', 'government', 'mathematics', 'physics'];

for (const c of ['SS1', 'SS2'] as const) {
  test(`${c}: every catalogue subject has exactly T1, T2, T3 (completeness, missing terms)`, () => {
    const by = new Map<string, string[]>();
    for (const r of reg[c]) by.set(r.subject, [...(by.get(r.subject) ?? []), r.term]);
    for (const s of ALL) assert.deepEqual((by.get(s) ?? []).sort(), ['T1', 'T2', 'T3'], `${c} ${s}`);
    assert.equal(by.size, ALL.length, `${c} has unexpected subjects`);
  });
  test(`${c}: no duplicate subject-term rows or duplicate slugs`, () => {
    const keys = reg[c].map((r) => `${r.subject_slug}|${r.term}`);
    assert.equal(new Set(keys).size, keys.length);
    const slugBySubject = new Map(reg[c].map((r) => [r.subject, r.subject_slug]));
    assert.equal(new Set(slugBySubject.values()).size, slugBySubject.size);
  });
  test(`${c}: verified rows match fingerprint registry and revised edition; unverified rows carry no source data`, () => {
    for (const r of reg[c]) {
      if (r.revised_source_state === 'FINGERPRINT_VERIFIED') {
        const f = fps.find((x) => x.source_id === r.revised_source_id);
        assert.ok(f, r.revised_source_id); assert.equal(f.sha256, r.revised_sha256); assert.equal(f.class, c);
        assert.equal(r.edition, 'October 2025'); assert.ok(f.source_url.includes(`/sss_${c.slice(2)}/necurrdc/`));
        assert.equal(r.topics_extracted, 'Y'); assert.ok(Number(r.topic_count) > 0);
      } else {
        assert.equal(r.revised_source_state, 'NOT_RECOVERED');
        assert.equal(r.revised_sha256, ''); assert.equal(r.edition, ''); assert.equal(r.topics_extracted, 'N');
        assert.equal(r.revised_source_id, '');
      }
    }
  });
  test(`${c}: no legacy substitution and nothing approved/verified downstream`, () => {
    for (const r of reg[c]) {
      for (const k of ['topics_reviewed_approved', 'lesson_path_verified', 'assessments_verified', 'student_access_verified']) assert.equal(r[k], 'N', `${c} ${r.subject} ${k}`);
      if (r.legacy_package_state !== 'NONE' || r.legacy_slug) assert.equal(r.revised_source_state === 'FINGERPRINT_VERIFIED', Boolean(r.revised_source_id), 'legacy presence must not imply revised coverage');
    }
  });
  test(`${c}: every unverified subject appears in PDFS_STILL_NEEDED and no verified one does`, () => {
    const needs = csv(`${D}/PDFS_STILL_NEEDED.csv`).filter((r) => r.class === c).map((r) => r.subject_slug);
    const unver = new Set(reg[c].filter((r) => r.revised_source_state !== 'FINGERPRINT_VERIFIED').map((r) => r.subject_slug));
    assert.deepEqual([...needs].sort(), [...unver].sort());
    assert.equal(new Set(needs).size, needs.length);
  });
}

test('review requirements recorded for Biology and Agriculture Science in both classes', () => {
  for (const c of ['SS1', 'SS2'] as const) {
    assert.ok(reg[c].filter((r) => r.subject_slug === 'biology').every((r) => r.review_requirements === 'BIOLOGY_SAFETY_REVIEW_PENDING'));
    assert.ok(reg[c].filter((r) => r.subject_slug === 'agriculture-science').every((r) => r.review_requirements === 'AGRIC_TECHNICAL_VETERINARY_SIGNOFF_PENDING'));
  }
});

test('SS2 legacy 21-subject register: all mapped or explicitly flagged; anomalies preserved', () => {
  const x = csv(`${D}/registers/LEGACY_CROSSWALK.csv`);
  assert.equal(x.length, 21);
  for (const r of x) assert.ok(r.mapping_state.includes('UNCONFIRMED') || r.mapping_state === 'NO_CONFIRMED_REVISED_EQUIVALENT');
  const unmapped = x.filter((r) => !r.revised_slug).map((r) => r.legacy_slug).sort();
  assert.deepEqual(unmapped, ['bookkeeping', 'civic-education', 'data-processing']);
  const get = (s: string, t: string) => reg.SS2.find((r) => r.legacy_slug === s && r.term === t)!;
  assert.equal(get('catering-craft', 'T1').legacy_term_note, 'LEGACY_NO_ARCHIVE_MEMBER');
  assert.equal(get('technical-drawing', 'T1').legacy_term_note, 'LEGACY_NO_ARCHIVE_MEMBER');
  assert.equal(get('food-and-nutrition', 'T1').legacy_term_note, 'LEGACY_BYTE_IDENTICAL_TO_T2_AND_HEADER_SAYS_T2');
  assert.equal(get('catering-craft', 'T1').legacy_archive_members_this_term, '0');
});

test('seven SS2 packages remain PENDING and none other exist; SS3 packages are not touched', () => {
  const dir = 'backend/src/db/ss23/subjects';
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')).sort();
  assert.deepEqual(files, SS2_PENDING);
  for (const f of files) assert.equal(JSON.parse(fs.readFileSync(`${dir}/${f}.json`, 'utf8')).package_status, 'PENDING', f);
});

test('review packets exist, are unsigned and PENDING', () => {
  for (const p of ['BIOLOGY_SAFETY_REVIEW_PACKET.md', 'AGRIC_TECHNICAL_VETERINARY_SIGNOFF_PACKET.md']) {
    const t = fs.readFileSync(`${D}/review-packets/${p}`, 'utf8');
    assert.match(t, /Status: \*\*PENDING - unsigned/); assert.match(t, /- Reviewer name:\s*\n/); assert.doesNotMatch(t, /Decision[^\n]*:\s*APPROVED\s*\n/);
  }
});
