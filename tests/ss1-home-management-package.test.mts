import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..', 'docs', 'curriculum', 'incoming', 'ss1', 'student_packages', 'home-management-nerdc-2025');

test('SS1 Home Management has all 38 NERDC topics and individual lesson drafts', () => {
  const index = readFileSync(path.join(pkg, 'SOURCE_TOPIC_INDEX.csv'), 'utf8');
  const rows = index.split(/\r?\n/).filter(line => line.startsWith('SS1-HM-NERDC25-T'));
  assert.equal(rows.length, 38);
  const lessons = readdirSync(path.join(pkg, 'lessons')).filter(name => /^\d{2}-.*\.md$/.test(name));
  assert.equal(lessons.length, 38);
  for (const name of lessons) {
    const body = readFileSync(path.join(pkg, 'lessons', name), 'utf8');
    assert.match(body, /Source locator:/);
    assert.match(body, /Source performance objectives/);
    assert.match(body, /NERDC knowledge and skills/);
    assert.match(body, /NERDC learning activity/);
    assert.match(body, /NERDC evaluation guide/);
    const content = body.split('## NERDC knowledge and skills')[1].split('## NERDC key competencies and values')[0];
    const key = body.split('## NERDC key competencies and values')[1].split('## NERDC learning activity')[0];
    const activity = body.split('## NERDC learning activity')[1].split('## NERDC teaching and learning resources')[0];
    const resources = body.split('## NERDC teaching and learning resources')[1].split('## NERDC evaluation guide')[0];
    for (const section of [content, key, activity, resources]) assert.doesNotMatch(section, /No text extracted from this column/);
    assert.doesNotMatch(body, /Not separately stated on this page/);
    assert.match(body, /Assessment and evidence/);
    assert.match(body, /subject-lead approval pending/);
    assert.match(body, /School term\/week:\*\* Not assigned/);
  }
});

test('SS1 Home Management source columns remain distinct on a multi-page topic', () => {
  const body = readFileSync(path.join(pkg, 'lessons', '10-communication-in-the-family.md'), 'utf8');
  const key = body.split('## NERDC key competencies and values')[1].split('## NERDC learning activity')[0];
  const activity = body.split('## NERDC learning activity')[1].split('## NERDC teaching and learning resources')[0];
  const resources = body.split('## NERDC teaching and learning resources')[1].split('## NERDC evaluation guide')[0];
  const evaluation = body.split('## NERDC evaluation guide')[1].split('## Suggested learning sequence')[0];
  assert.doesNotMatch(key, /Students are guided to/);
  assert.match(activity, /Students are guided to/i);
  assert.doesNotMatch(resources, /Students to:/i);
  assert.match(evaluation, /Students to:/i);
});

test('SS1 Home Management objective register has 172 unique stable source-linked IDs', () => {
  const text = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const ids = [...text.matchAll(/^(SS1-HM-NERDC25-T\d{2}-OBJ\d{2}),/gm)].map(m => m[1]);
  assert.equal(ids.length, 172);
  assert.equal(new Set(ids).size, 172);
  assert.match(text, /NERDC_SOURCE_TEXT_EXTRACTION_PENDING_VISUAL_QA/);
  assert.match(text, /pending_visual_and_subject_lead_review/);
});

test('SS1 Home Management term alignment does not invent term or week assignments', () => {
  const text = readFileSync(path.join(pkg, 'TOPIC_ALIGNMENT.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS1,'));
  assert.equal(rows.length, 38);
  assert.ok(rows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,')));
});

test('SS1 Home Management package pins the official source and records approval gates', () => {
  const text = readFileSync(path.join(pkg, 'VALIDATION.md'), 'utf8');
  assert.match(text, /579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633/);
  assert.match(text, /visual QA and subject-lead approval: pending/);
  assert.match(text, /No production import/);
});

test('SS1 Home Management topic and objective evidence registers are complete and ID-aligned', () => {
  const topicRegister = readFileSync(path.join(pkg, 'TOPIC_REGISTER.csv'), 'utf8');
  const topicRows = topicRegister.split(/\r?\n/).filter(line => line.startsWith('SS1-HM-T'));
  assert.equal(topicRows.length, 38);
  const objectiveRegister = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const objectiveIds = [...objectiveRegister.matchAll(/^(SS1-HM-NERDC25-T\d{2}-OBJ\d{2}),/gm)].map(m => m[1]);
  assert.equal(objectiveIds.length, 172);
  const evidence = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
  const evidenceIds = [...evidence.matchAll(/^(SS1-HM-NERDC25-T\d{2}-OBJ\d{2}),/gm)].map(m => m[1]);
  assert.equal(evidenceIds.length, 172);
  assert.deepEqual(evidenceIds, objectiveIds);
  const evidenceHeader = evidence.split(/\r?\n/)[0].split(',');
  assert.deepEqual(evidenceHeader, ['objective_id', 'topic_id', 'evidence_ref', 'lesson_file', 'evidence_expectation', 'evidence_file', 'completion_status', 'teacher_review_status', 'reviewer', 'review_date']);
  const evidenceRows = evidence.split(/\r?\n/).filter(line => line.startsWith('SS1-HM-NERDC25-T'));
  assert.equal(evidenceRows.length, 172);
  assert.ok(evidenceRows.every(line => line.includes(',not_assessed,pending_subject_lead_review,,') || line.endsWith(',not_assessed,pending_subject_lead_review,,') || line.endsWith(',not_assessed,pending_subject_lead_review,')));
  assert.equal(new Set(evidenceIds).size, 172);
});

test('SS1 Home Management assessment bank and gap report retain school approval gates', () => {
  const bank = readFileSync(path.join(pkg, 'ASSESSMENT_BANK.md'), 'utf8');
  assert.equal(bank.split(/\r?\n/).filter(line => /^\d+\. /.test(line)).length, 38);
  assert.match(bank, /Marking guidance/);
  const gaps = readFileSync(path.join(pkg, 'COVERAGE_GAP_REPORT.md'), 'utf8');
  assert.match(gaps, /school owner confirms whether Home Management is offered/i);
  assert.match(gaps, /subject lead/i);
});
