import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SS2_NERDC_PREVIEW } from '../backend/src/data/nerdcPreviewSS2.js';

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let value = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { value += '"'; i++; } else if (c === '"') quoted = false; else value += c; }
    else if (c === '"') quoted = true; else if (c === ',') { row.push(value); value = ''; }
    else if (c === '\n') { row.push(value.replace(/\r$/, '')); rows.push(row); row = []; value = ''; } else value += c;
  }
  if (value.length || row.length) { row.push(value); rows.push(row); } return rows;
}

test('SS2 Visual Arts preview matches every verified official TOC row and PDF fingerprint', async () => {
  const csv = parseCsv(await readFile(new URL('../docs/curriculum/secondary/ss2/NERDC_SS2_VISUAL_ARTS_TOC.csv', import.meta.url), 'utf8'));
  const headers = csv[0]; const rows = csv.slice(1).filter(row => row.length > 1).map(row => Object.fromEntries(headers.map((key, i) => [key, row[i] ?? ''])) as Record<string,string>);
  const fingerprints = parseCsv(await readFile(new URL('../docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', import.meta.url), 'utf8'));
  const fingerprint = fingerprints.slice(1).find(row => row[0] === 'SS2_VISUAL_ARTS');
  assert.ok(fingerprint, 'missing SS2 official PDF fingerprint');
  assert.equal(SS2_NERDC_PREVIEW.length, 1);
  const item = SS2_NERDC_PREVIEW[0];
  assert.equal(item.class_name, 'SS2'); assert.equal(item.subject_name, 'Visual Arts');
  assert.equal(item.source_id, 'SS2_VISUAL_ARTS'); assert.equal(item.source_url, fingerprint[3]); assert.equal(item.source_sha256, fingerprint[5]);
  assert.equal(item.source_url, rows[0].source_url); assert.equal(item.source_sha256, rows[0].binary_sha256);
  assert.equal(item.topics.length, rows.length); assert.equal(rows.length, 22);
  for (const [i, topic] of item.topics.entries()) {
    assert.equal(topic.topic_index, i + 1); assert.equal(topic.title, rows[i].topic);
    assert.equal(topic.theme, rows[i].theme); assert.equal(topic.official_page, rows[i].official_page);
    assert.equal(topic.learning_outcome, rows[i].learning_outcome); assert.equal(topic.registered_learning_outcome, rows[i].learning_outcome);
    assert.ok(!('source_material' in topic)); assert.ok(!('term_allocation' in topic));
  }
});

test('SS2 Visual Arts catalogue remains a class-scoped reference-only feature', async () => {
  const route = await readFile(new URL('../backend/src/routes/nerdcPreview.ts', import.meta.url), 'utf8');
  assert.match(route, /student\.class_name === 'SS2' \|\| student\.class_name === 'SS 2'[\s\S]*?SS2_NERDC_PREVIEW/);
  assert.match(route, /mode: 'PREVIEW_ONLY'/); assert.match(route, /active timetable and assessment sequence remain unchanged/);
});
