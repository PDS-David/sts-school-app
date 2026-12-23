import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'docs', 'curriculum', 'incoming', 'ss1', 'student_packages');
const subjects = [
  { slug: 'islamic-studies-nerdc-2025', name: 'Islamic Studies', code: 'IS', topics: 21, objectives: 82, hash: 'eb2594e336bfb41022fd9a015b5f4d18189250d7b28a6917220a0c74b9e9da20' },
  { slug: 'crs-nerdc-2025', name: 'Christian Religious Studies', code: 'CRS', topics: 21, objectives: 74, hash: '88b5f2524cc2182800760468c84ef42dd45ee1580ad461e0ab93adad32fc1acd' },
  { slug: 'nigerian-history-nerdc-2025', name: 'Nigerian History', code: 'NH', topics: 10, objectives: 32, hash: 'b5cd035e46362f84f29b4234e644dbd11c63d19a51829263d3462ac23ed278b4' },
];

test('SS1 Islamic Studies, CRS and Nigerian History topic and lesson counts are complete', () => {
  for (const subject of subjects) {
    const pkg = path.join(root, subject.slug);
    const topics = readFileSync(path.join(pkg, 'SOURCE_TOPIC_INDEX.csv'), 'utf8').split(/\r?\n/).filter(line => line.startsWith(`SS1-${subject.code}-NERDC25-T`));
    const lessons = readdirSync(path.join(pkg, 'lessons')).filter(name => /^\d{2}-.*\.md$/.test(name));
    assert.equal(topics.length, subject.topics, subject.name);
    assert.equal(lessons.length, subject.topics, subject.name);
    for (const name of lessons) {
      const body = readFileSync(path.join(pkg, 'lessons', name), 'utf8');
      assert.match(body, /Source locator:/, name);
      assert.match(body, /Source performance objectives/, name);
      assert.match(body, /NERDC knowledge and skills/, name);
      assert.match(body, /NERDC key competencies and values/, name);
      assert.match(body, /NERDC learning activities/, name);
      assert.match(body, /NERDC teaching and learning resources/, name);
      assert.match(body, /NERDC evaluation guide/, name);
      const content = body.split('## NERDC knowledge and skills')[1].split('## NERDC key competencies and values')[0];
      const key = body.split('## NERDC key competencies and values')[1].split('## NERDC learning activities')[0];
      const resources = body.split('## NERDC teaching and learning resources')[1].split('## NERDC evaluation guide')[0];
      for (const section of [content, key, resources]) assert.doesNotMatch(section, /No separate text extracted/, name);
      assert.match(body, /School term\/week:\*\* Not assigned/, name);
      assert.match(body, /subject-lead approval pending/, name);
      assert.match(body, /Do not require learners to disclose personal religious beliefs/, name);
    }
  }
});

test('SS1 religious studies and history objective registers contain 188 unique objectives', () => {
  let total = 0;
  const ids = [];
  for (const subject of subjects) {
    const text = readFileSync(path.join(root, subject.slug, 'OBJECTIVE_REGISTER.csv'), 'utf8');
    const subjectIds = [...text.matchAll(new RegExp(`^(SS1-${subject.code}-NERDC25-T\\d{2}-OBJ\\d{2}),`, 'gm'))].map(match => match[1]);
    assert.equal(subjectIds.length, subject.objectives, subject.name);
    total += subjectIds.length;
    ids.push(...subjectIds);
    assert.match(text, /NERDC_SOURCE_TEXT_EXTRACTION_PENDING_VISUAL_QA/);
  }
  assert.equal(total, 188);
  assert.equal(new Set(ids).size, 188);
});

test('SS1 religious studies and history alignment does not invent school terms or offerings', () => {
  for (const subject of subjects) {
    const text = readFileSync(path.join(root, subject.slug, 'TOPIC_ALIGNMENT.csv'), 'utf8');
    const rows = text.split(/\r?\n/).filter(line => line.startsWith(`SS1,${subject.name},`));
    assert.equal(rows.length, subject.topics, subject.name);
    assert.ok(rows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,NERDC_TOPIC_ONLY')));
  }
});

test('SS1 religious and history packages preserve separate source columns', () => {
  const samples = [
    ['islamic-studies-nerdc-2025', '01-study-of-the-quran-77-1-50-surat-al-mursalat.md'],
    ['crs-nerdc-2025', '01-gods-love-for-humanity.md'],
    ['nigerian-history-nerdc-2025', '01-ecology-and-agricultural-production-in-nigeria.md'],
  ];
  for (const [folder, filename] of samples) {
    const body = readFileSync(path.join(root, folder, 'lessons', filename), 'utf8');
    const key = body.split('## NERDC key competencies and values')[1].split('## NERDC learning activities')[0];
    const activity = body.split('## NERDC learning activities')[1].split('## NERDC teaching and learning resources')[0];
    const resources = body.split('## NERDC teaching and learning resources')[1].split('## NERDC evaluation guide')[0];
    const evaluation = body.split('## NERDC evaluation guide')[1].split('## Suggested learning sequence')[0];
    assert.doesNotMatch(key, /Students are guided to/);
    assert.match(activity, /Students are guided to/);
    assert.doesNotMatch(resources, /Students to:/);
    if (!evaluation.includes('No separate evaluation text extracted')) assert.match(evaluation, /Students to:/);
  }
});

test('SS1 religious and history validation reports pin all three official sources', () => {
  for (const subject of subjects) {
    const text = readFileSync(path.join(root, subject.slug, 'VALIDATION.md'), 'utf8');
    assert.ok(text.includes(subject.hash), subject.name);
    assert.match(text, /Full page-image verification, subject-lead review/);
    assert.match(text, /No production import/);
  }
});

test('SS1 religious studies and history evidence registers align one-to-one with source objectives', () => {
  for (const subject of subjects) {
    const pkg = path.join(root, subject.slug);
    const objectiveText = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
    const evidenceText = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
    const objectiveIds = [...objectiveText.matchAll(new RegExp(`^(SS1-${subject.code}-NERDC25-T\\d{2}-OBJ\\d{2}),`, 'gm'))].map(match => match[1]);
    const evidenceIds = [...evidenceText.matchAll(new RegExp(`^(SS1-${subject.code}-NERDC25-T\\d{2}-OBJ\\d{2}),`, 'gm'))].map(match => match[1]);
    assert.equal(evidenceIds.length, subject.objectives, subject.name);
    assert.deepEqual(evidenceIds, objectiveIds, subject.name);
    assert.match(evidenceText, /evidence_status,assessment_status/);
    assert.match(evidenceText, /not_assessed,not_assessed/);
    assert.match(evidenceText, /pending_visual_and_subject_lead_review/);
  }
});
