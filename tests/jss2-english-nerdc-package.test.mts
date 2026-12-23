import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..', 'docs', 'curriculum', 'incoming', 'jss2', 'student_packages', 'english-studies-nerdc-2025');

test('JSS2 English NERDC package contains all 20 topic lessons', () => {
  const lessons = readdirSync(pkg).filter(name => /^\d{2}-.*\.md$/.test(name));
  assert.equal(lessons.length, 20);
  assert.deepEqual(lessons, [...lessons].sort());
  for (const name of lessons) {
    const body = readFileSync(path.join(pkg, name), 'utf8');
    assert.match(body, /Source locator:/, name);
    assert.match(body, /learning objectives/i, name);
    assert.match(body, /Learning activity/i, name);
    assert.match(body, /Assessment/i, name);
    assert.match(body, /Term\/week: Not specified/i, name);
  }
});

test('JSS2 English objective register contains 49 unique source-linked objective IDs', () => {
  const text = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const ids = [...text.matchAll(/^(JSS2-ENG-NERDC25-\d{2}-\d{2}),/gm)].map(m => m[1]);
  assert.equal(ids.length, 49);
  assert.equal(new Set(ids).size, 49);
  assert.match(text, /NERDC_PARAPHRASE/);
  assert.match(text, /pending_subject_lead_review/);
});

test('JSS2 English alignment leaves all official term allocations unassigned', () => {
  const text = readFileSync(path.join(pkg, 'TERM_ALIGNMENT_AND_SOURCE_CROSSWALK.csv'), 'utf8');
  const topicRows = text.split(/\r?\n/).filter(line => line.startsWith('NERDC_TOPIC,'));
  const schoolRows = text.split(/\r?\n/).filter(line => line.startsWith('SCHOOL_NOTE,'));
  assert.equal(topicRows.length, 20);
  assert.equal(schoolRows.length, 4);
  assert.ok(topicRows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,')));
  assert.match(text, /LEGACY-W02/);
  assert.match(text, /LEGACY-W03/);
  assert.match(text, /LEGACY-W04/);
  assert.match(text, /LEGACY-W05/);
});

test('JSS2 English assessment bank covers all 20 topics', () => {
  const text = readFileSync(path.join(pkg, 'ASSESSMENT_BANK.md'), 'utf8');
  for (let i = 1; i <= 20; i++) assert.match(text, new RegExp('^' + i + '\\.', 'm'));
  assert.match(text, /Answer and marking guidance/);
});

test('JSS2 English package identifies the exact September 2025 NERDC source', () => {
  const text = readFileSync(path.join(pkg, 'README.md'), 'utf8');
  assert.match(text, /September 2025/);
  assert.match(text, /4f845ccc7fffe91185b14488bdb3c3763dd9cb978ed29d98a085a66732c00037/);
  assert.match(text, /term allocation.*NOT_SPECIFIED/i);
  assert.match(text, /No term or week assignment is inferred/i);
});
