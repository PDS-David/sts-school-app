import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..', 'docs', 'curriculum', 'incoming', 'ss1', 'student_packages', 'visual-arts-nerdc-2025');

test('SS1 Visual Arts contains all 22 NERDC topics and lesson drafts', () => {
  const index = readFileSync(path.join(pkg, 'SOURCE_TOPIC_INDEX.csv'), 'utf8');
  const rows = index.split(/\r?\n/).filter(line => line.startsWith('SS1-VA-NERDC25-T'));
  assert.equal(rows.length, 22);
  const lessons = readdirSync(path.join(pkg, 'lessons')).filter(name => /^\d{2}-.*\.md$/.test(name));
  assert.equal(lessons.length, 22);
  for (const name of lessons) {
    const body = readFileSync(path.join(pkg, 'lessons', name), 'utf8');
    assert.match(body, /Source locator:/);
    assert.match(body, /Source performance objectives/);
    assert.match(body, /NERDC knowledge and skills/);
    assert.match(body, /NERDC key competencies and values/);
    assert.match(body, /NERDC learning activities/);
    assert.match(body, /NERDC teaching and learning resources/);
    assert.match(body, /NERDC evaluation guide/);
    assert.doesNotMatch(body, /No separate text extracted/);
    assert.doesNotMatch(body, /No separate evaluation text/);
    assert.match(body, /Studio safety, cultural respect and copyright/);
    assert.match(body, /subject-lead approval pending/);
    assert.match(body, /School term\/week:\*\* Not assigned/);
  }
});

test('SS1 Visual Arts source columns are separated rather than merged', () => {
  const body = readFileSync(path.join(pkg, 'lessons', '01-introduction-to-visual-arts.md'), 'utf8');
  const key = body.split('## NERDC key competencies and values')[1].split('## NERDC learning activities')[0];
  const activity = body.split('## NERDC learning activities')[1].split('## NERDC teaching and learning resources')[0];
  const resources = body.split('## NERDC teaching and learning resources')[1].split('## NERDC evaluation guide')[0];
  const evaluation = body.split('## NERDC evaluation guide')[1].split('## Suggested practical sequence')[0];
  assert.doesNotMatch(key, /Students are guided to/);
  assert.match(activity, /Students are guided to/);
  assert.doesNotMatch(activity, /Papers in different\s+colours/);
  assert.match(resources, /Papers in different\s+colours/);
  assert.doesNotMatch(resources, /Students to:/);
  assert.match(evaluation, /Students to:/);
});

test('SS1 Visual Arts objective register has 89 unique source-linked objectives', () => {
  const text = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const ids = [...text.matchAll(/^(SS1-VA-NERDC25-T\d{2}-OBJ\d{2}),/gm)].map(m => m[1]);
  assert.equal(ids.length, 89);
  assert.equal(new Set(ids).size, 89);
  assert.match(text, /NERDC_SOURCE_TEXT_EXTRACTION_PENDING_VISUAL_QA/);
  assert.match(text, /pending_visual_and_subject_lead_review/);
});

test('SS1 Visual Arts alignment leaves term/week and school offering unassigned', () => {
  const text = readFileSync(path.join(pkg, 'TOPIC_ALIGNMENT.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS1,Visual Arts,'));
  assert.equal(rows.length, 22);
  assert.ok(rows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,NERDC_TOPIC_ONLY')));
});

test('SS1 Visual Arts package pins the official PDF and records approval gates', () => {
  const text = readFileSync(path.join(pkg, 'VALIDATION.md'), 'utf8');
  assert.match(text, /1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0/);
  assert.match(text, /Full page-image verification, subject-lead review/);
  assert.match(text, /No production import/);
});

test('SS1 Visual Arts topic and objective evidence registers are complete and ID-aligned', () => {
  const topicRegister = readFileSync(path.join(pkg, 'TOPIC_REGISTER.csv'), 'utf8');
  const topicRows = topicRegister.split(/\r?\n/).filter(line => line.startsWith('SS1-VA-T'));
  assert.equal(topicRows.length, 22);
  const objectiveRegister = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const objectiveIds = [...objectiveRegister.matchAll(/^(SS1-VA-NERDC25-T\d{2}-OBJ\d{2}),/gm)].map(m => m[1]);
  assert.equal(objectiveIds.length, 89);
  const evidence = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
  const evidenceIds = [...evidence.matchAll(/^(SS1-VA-NERDC25-T\d{2}-OBJ\d{2}),/gm)].map(m => m[1]);
  assert.equal(evidenceIds.length, 89);
  assert.deepEqual(evidenceIds, objectiveIds);
  const evidenceHeader = evidence.split(/\r?\n/)[0].split(',');
  assert.deepEqual(evidenceHeader, ['objective_id', 'topic_id', 'evidence_ref', 'lesson_file', 'evidence_expectation', 'evidence_file', 'completion_status', 'teacher_review_status', 'reviewer', 'review_date']);
  const evidenceRows = evidence.split(/\r?\n/).filter(line => line.startsWith('SS1-VA-NERDC25-T'));
  assert.equal(evidenceRows.length, 89);
  assert.ok(evidenceRows.every(line => line.includes(',not_assessed,pending_subject_lead_review,,') || line.endsWith(',not_assessed,pending_subject_lead_review,,') || line.endsWith(',not_assessed,pending_subject_lead_review,')));
});

test('SS1 Visual Arts assessment and source-gap reports cover all topics and preserve approval gates', () => {
  const bank = readFileSync(path.join(pkg, 'ASSESSMENT_BANK.md'), 'utf8');
  assert.equal(bank.split(/\r?\n/).filter(line => /^\d+\. /.test(line)).length, 22);
  assert.match(bank, /Marking guidance/);
  const gaps = readFileSync(path.join(pkg, 'COVERAGE_GAP_REPORT.md'), 'utf8');
  assert.match(gaps, /school owner confirms whether Visual Arts is offered/i);
  assert.match(gaps, /subject lead/);
  const source = readFileSync(path.join(pkg, 'SOURCE_RECONCILIATION.md'), 'utf8');
  assert.match(source, /1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0/);
  assert.match(source, /89/);
});
