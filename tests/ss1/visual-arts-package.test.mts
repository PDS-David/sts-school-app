import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..', '..', 'docs', 'curriculum', 'incoming', 'ss1', 'student_packages', 'visual-arts-nerdc-2025');

test('SS1 Visual Arts package contains all 22 topic lesson drafts', () => {
  const lessons = readdirSync(path.join(pkg, 'lessons')).filter(name => name.endsWith('.md'));
  assert.equal(lessons.length, 22);
  for (const name of lessons) {
    const text = readFileSync(path.join(pkg, 'lessons', name), 'utf8');
    assert.match(text, /Source locator:/, name);
    assert.match(text, /Original lesson outcomes/i, name);
    assert.match(text, /Learning activity/i, name);
    assert.match(text, /Assessment/i, name);
    assert.match(text, /Safety, rights and inclusion/i, name);
    assert.match(text, /Term\/week:\*\* Not specified/i, name);
  }
});

test('SS1 Visual Arts topic register contains 22 topics and 89 source objectives', () => {
  const text = readFileSync(path.join(pkg, 'TOPIC_REGISTER.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS1-VA-T'));
  assert.equal(rows.length, 22);
  assert.ok(rows.every(line => line.includes(',NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,pending_subject_lead_review')));
  const objectiveTotal = rows.reduce((sum, line) => {
    const match = line.match(/,(\d+),NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,/);
    assert.ok(match, line);
    return sum + Number(match[1]);
  }, 0);
  assert.equal(objectiveTotal, 89);
});

test('SS1 Visual Arts objective register contains 89 unique exact page locators', () => {
  const text = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS1-VA-NERDC25-T'));
  const ids = rows.map(line => line.split(',')[0]);
  assert.equal(rows.length, 89);
  assert.equal(new Set(ids).size, 89);
  assert.match(text, /official_printed_page,physical_pdf_page/);
  assert.match(text, /Performance Objectives column, item/);
  assert.ok(rows.every(line => {
    const match = line.match(/,(\\d+),(\\d+),"Performance Objectives column, item \\d+"/);
    assert.ok(match, line);
    return Number(match[2]) === Number(match[1]) + 11;
  }));
});

test('SS1 Visual Arts alignment leaves school terms and offering unconfirmed', () => {
  const text = readFileSync(path.join(pkg, 'TOPIC_ALIGNMENT.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS 1,Visual Arts,'));
  assert.equal(rows.length, 22);
  assert.ok(rows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,SOURCE_ONLY_PENDING_SCHOOL_DECISION')));
});

test('SS1 Visual Arts evidence register contains 89 unassessed objective rows', () => {
  const text = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS1-VA-NERDC25-T'));
  assert.equal(rows.length, 89);
  assert.ok(rows.every(line => line.includes(',not_assessed,pending_subject_lead_review,')));
});

test('SS1 Visual Arts assessment bank covers all 22 topics', () => {
  const text = readFileSync(path.join(pkg, 'ASSESSMENT_BANK.md'), 'utf8');
  const prompts = text.split(/\r?\n/).filter(line => /^\d+\. /.test(line));
  assert.equal(prompts.length, 22);
  assert.match(text, /Marking guidance/);
});

test('SS1 Visual Arts README records the verified source fingerprint and counts', () => {
  const text = readFileSync(path.join(pkg, 'README.md'), 'utf8');
  assert.match(text, /22 topics/);
  assert.match(text, /89/);
  assert.match(text, /1fa6cfc5603ed0118c71acc8bf516eb0062db6e7c02b8508af9beafa599180c0/);
  assert.match(text, /PDF page count: 39/);
  assert.match(text, /school offering and term\/week allocation remain unconfirmed/i);
});
