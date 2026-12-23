import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..', 'docs', 'curriculum', 'incoming', 'jss2', 'student_packages', 'nigerian-history-nerdc-2025');

test('JSS2 Nigerian History package contains all seven NERDC topic lessons', () => {
  const lessons = readdirSync(pkg).filter(name => /^\d{2}-.*\.md$/.test(name));
  assert.equal(lessons.length, 7);
  assert.deepEqual(lessons, [...lessons].sort());
  for (const name of lessons) {
    const text = readFileSync(path.join(pkg, name), 'utf8');
    assert.match(text, /Source locator:/, name);
    assert.match(text, /Source-aligned learning objectives/i, name);
    assert.match(text, /Learning activity/i, name);
    assert.match(text, /Assessment/i, name);
    assert.match(text, /Term\/week:\*\* Not specified/i, name);
  }
});

test('JSS2 Nigerian History objective register has 29 unique source-linked IDs', () => {
  const text = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const ids = [...text.matchAll(/^(JSS2-NH-NERDC25-T\d{2}-OBJ\d{2}),/gm)].map(m => m[1]);
  assert.equal(ids.length, 29);
  assert.equal(new Set(ids).size, 29);
  assert.match(text, /NERDC_PARAPHRASE/);
  assert.match(text, /pending_subject_lead_review/);
  assert.match(text, /Identify locations of centralised states in Nigeria/);
});

test('JSS2 Nigerian History alignment does not invent term or week assignments', () => {
  const text = readFileSync(path.join(pkg, 'TOPIC_ALIGNMENT.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('JSS 2,'));
  assert.equal(rows.length, 7);
  assert.ok(rows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,')));
});

test('JSS2 Nigerian History assessment bank covers the seven topics', () => {
  const text = readFileSync(path.join(pkg, 'ASSESSMENT_BANK.md'), 'utf8');
  assert.match(text, /1\. Locate Hausa communities/);
  assert.match(text, /16\. Compare one feature/);
  assert.match(text, /Marking guidance/);
});

test('JSS2 Nigerian History package prevents the ancient Ghana and modern Ghana conflation', () => {
  const lesson = readFileSync(path.join(pkg, '05-ghana-empire.md'), 'utf8');
  const readme = readFileSync(path.join(pkg, 'README.md'), 'utf8');
  assert.match(lesson, /not.*modern Republic of Ghana/i);
  assert.match(readme, /not the same polity or territory as the modern Republic of Ghana/i);
  assert.match(readme, /4f845|c38882f938eb5bf2e9ffe31b0496f612270f72d5e3e5fa04b9c15b31ca16f048/);
});

test('objective evidence register is complete, source-linked and starts unassessed', () => {
  const evidence = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
  const objective = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const objectiveIds = [...objective.matchAll(/^((JSS2-NH-NERDC25-T\d{2}-OBJ\d{2})),/gm)].map(m => m[1]);
  const evidenceRows = evidence.split(/\\r?\\n/).filter(line => line.startsWith('"JSS2-'));
  const evidenceIds = [...evidence.matchAll(/^"((JSS2-NH-NERDC25-T\d{2}-OBJ\d{2}))",/gm)].map(m => m[1]);
  assert.equal(objectiveIds.length, 29);
  assert.equal(evidenceIds.length, 29);
  assert.deepEqual(evidenceIds, objectiveIds);
  assert.equal(new Set(evidenceIds).size, 29);
  assert.match(evidence.split(/\\r?\\n/)[0], /^objective_id,topic_id,evidence_ref,lesson_file,/);
  assert.ok(evidenceRows.every(line => line.includes(',"not_assessed","pending_subject_lead_review","",""')));
  const locators = [...evidence.matchAll(/^"[^"]+","[^"]+","[^"]+","([^"]+)"/gm)].map(m => m[1]);
  assert.equal(locators.length, 29);
  for (const locator of locators) {
    assert.ok(!locator.startsWith('lessons/'), locator);
    assert.ok(readFileSync(path.join(pkg, locator), 'utf8').length > 0, locator);
  }
});
