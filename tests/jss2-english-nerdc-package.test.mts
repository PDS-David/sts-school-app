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
    assert.match(body, /Term\/week:\*\* Not specified/i, name);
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
  const schemeRows = text.split(/\r?\n/).filter(line => line.startsWith('SCHOOL_SCHEME,'));
  const detailedRows = text.split(/\r?\n/).filter(line => line.startsWith('SCHOOL_DETAILED_NOTE,'));
  assert.equal(topicRows.length, 20);
  assert.equal(schemeRows.length, 12);
  assert.equal(detailedRows.length, 4);
  assert.ok(topicRows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,')));
  assert.match(text, /SCHEME_ONLY_NO_DETAILED_NOTE/);
  assert.match(text, /DETAILED_NOTE_PARSED/);
  assert.match(text, /,12-13,/);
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

test('school English extraction preserves scheme table and four detailed lesson sections', () => {
  const text = readFileSync(path.resolve(pkg, '..', '..', 'english-t1-school-source-extract.md'), 'utf8');
  assert.match(text, /093e4e4183a9a97b69f2cd490dd0cb476ff3f3a5284d54e9d5b95b37f10ff7c7/);
  assert.match(text, /Body paragraphs\/table rows extracted: 435/);
  assert.match(text, /TABLE ROW \| 12 – 13 \| EXAMINATION/);
  for (const week of ['WEEK TWO (2)', 'WEEK THREE (3)', 'WEEK FOUR (4)', 'WEEK FIVE (5)']) {
    assert.ok(text.includes(week), `missing detailed source section ${week}`);
  }
});

test('JSS2 English coverage gap report distinguishes absent and partial scheme evidence', () => {
  const text = readFileSync(path.join(pkg, 'COVERAGE_GAP_REPORT.md'), 'utf8');
  for (const topic of [
    'Topic 1 — Debate',
    'Topic 3 — Oral Summary',
    'Topic 4 — Reading with Fluency',
    'Topic 8 — Reading for Summary',
    'Topic 12 — Sentence Types by Function',
    'Topic 13 — Simple, Compound and Complex Sentence Structures',
    'Topic 19 — Skit-Making',
    'Topic 20 — Writing Dialogues',
  ]) assert.ok(text.includes(topic), `missing gap entry ${topic}`);
  assert.match(text, /No topic is silently removed/);
});

test('objective evidence register is complete, source-linked and starts unassessed', () => {
  const evidence = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
  const objective = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const objectiveIds = [...objective.matchAll(/^((JSS2-ENG-NERDC25-\d{2}-\d{2})),/gm)].map(m => m[1]);
  const evidenceRows = evidence.split(/\\r?\\n/).filter(line => line.startsWith('"JSS2-'));
  const evidenceIds = [...evidence.matchAll(/^"((JSS2-ENG-NERDC25-\d{2}-\d{2}))",/gm)].map(m => m[1]);
  assert.equal(objectiveIds.length, 49);
  assert.equal(evidenceIds.length, 49);
  assert.deepEqual(evidenceIds, objectiveIds);
  assert.equal(new Set(evidenceIds).size, 49);
  assert.match(evidence.split(/\\r?\\n/)[0], /^objective_id,topic_id,evidence_ref,lesson_file,/);
  assert.ok(evidenceRows.every(line => line.includes(',"not_assessed","pending_subject_lead_review","",""')));
  const locators = [...evidence.matchAll(/^"[^"]+","[^"]+","[^"]+","([^"]+)"/gm)].map(m => m[1]);
  assert.equal(locators.length, 49);
  for (const locator of locators) {
    assert.ok(!locator.startsWith('lessons/'), locator);
    assert.ok(readFileSync(path.join(pkg, locator), 'utf8').length > 0, locator);
  }
});
