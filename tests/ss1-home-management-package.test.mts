import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, '..', 'docs', 'curriculum', 'incoming', 'ss1', 'student_packages', 'home-management-nerdc-2025');

test('SS1 Home Management package contains all 38 topic lesson drafts', () => {
  const lessons = readdirSync(path.join(pkg, 'lessons')).filter(name => name.endsWith('.md'));
  assert.equal(lessons.length, 38);
  for (const name of lessons) {
    const text = readFileSync(path.join(pkg, 'lessons', name), 'utf8');
    assert.match(text, /Source locator:/, name);
    assert.match(text, /Original lesson outcomes/i, name);
    assert.match(text, /Learning activity/i, name);
    assert.match(text, /Assessment/i, name);
    assert.match(text, /Safety and inclusion/i, name);
    assert.match(text, /Term\/week:\*\* Not specified/i, name);
  }
});

test('SS1 Home Management topic register contains 38 source-located topics', () => {
  const text = readFileSync(path.join(pkg, 'TOPIC_REGISTER.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS1-HM-T'));
  assert.equal(rows.length, 38);
  assert.ok(rows.every(line => line.includes(',NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,pending_subject_lead_review')));
  const objectiveTotal = rows.reduce((sum, line) => {
    const match = line.match(/,(\\d+),NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,/);
    assert.ok(match, line);
    return sum + Number(match[1]);
  }, 0);
  assert.equal(objectiveTotal, 172);
});

test('SS1 Home Management objective register contains 172 unique objective locators', () => {
  const text = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const ids = [...text.matchAll(/^(SS1-HM-NERDC25-T\d{2}-PO\d{2}),/gm)].map(m => m[1]);
  assert.equal(ids.length, 172);
  assert.equal(new Set(ids).size, 172);
  assert.match(text, /official_printed_page,physical_pdf_page/);
  assert.match(text, /Performance Objectives column, item/);
  const objectiveRows = text.split(/\\r?\\n/).filter(line => line.startsWith('SS1-HM-NERDC25-T'));
  assert.ok(objectiveRows.every(line => Number(line.split(',')[8]) === Number(line.split(',')[7]) + 13));
  assert.match(text, /not_assessed/);
  assert.match(text, /objective_text_reproduced,review_status/);
});

test('SS1 Home Management alignment leaves school terms and offering unconfirmed', () => {
  const text = readFileSync(path.join(pkg, 'TOPIC_ALIGNMENT.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS 1,Home Management,'));
  assert.equal(rows.length, 38);
  assert.ok(rows.every(line => line.includes(',NOT_SPECIFIED,NOT_ASSIGNED,NOT_ASSIGNED,NOT_CONFIRMED,SOURCE_ONLY_PENDING_SCHOOL_DECISION')));
});

test('SS1 Home Management evidence register contains 172 unassessed objective rows', () => {
  const text = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
  const rows = text.split(/\r?\n/).filter(line => line.startsWith('SS1-HM-NERDC25-T'));
  assert.equal(rows.length, 172);
  assert.ok(rows.every(line => line.includes(',not_assessed,pending_subject_lead_review,')));
});

test('SS1 Home Management assessment bank covers all 38 topics', () => {
  const text = readFileSync(path.join(pkg, 'ASSESSMENT_BANK.md'), 'utf8');
  const prompts = text.split(/\r?\n/).filter(line => /^\d+\. /.test(line));
  assert.equal(prompts.length, 38);
  assert.match(text, /Marking guidance/);
});

test('SS1 Home Management README records verified source fingerprint and topic count', () => {
  const text = readFileSync(path.join(pkg, 'README.md'), 'utf8');
  assert.match(text, /38 topics/);
  assert.match(text, /172/);
  assert.match(text, /579103712d31a57a69708b2c8511465e3ae9c40b78ab1693b0a0a92c86277633/);
  assert.match(text, /PDF page count: 60/);
  assert.match(text, /school offering and term\/week allocation remain unconfirmed/i);
});
