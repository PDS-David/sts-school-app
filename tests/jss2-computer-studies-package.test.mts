import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'docs', 'curriculum', 'incoming', 'jss2');
const pkg = path.join(root, 'student_packages', 'computer-studies');

function csvRows(text: string): string[][] {
  return text.trim().split(/\r?\n/).map(line => line.split(','));
}

test('JSS2 Computer Studies package contains ten sequenced lesson drafts', () => {
  const lessons = readdirSync(pkg).filter(name => /^\d{2}-.*\.md$/.test(name));
  assert.equal(lessons.length, 10);
  assert.deepEqual(lessons, [...lessons].sort());
  for (const name of lessons) {
    const body = readFileSync(path.join(pkg, name), 'utf8');
    assert.match(body, /Status:.*draft/i, name);
    assert.match(body, /Learning outcomes/i, name);
    assert.match(body, /Assessment/i, name);
    assert.match(body, /Original source/i, name);
  }
});

test('authored objective register has 30 unique stable IDs and declared provenance', () => {
  const rows = csvRows(readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8'));
  const header = rows[0];
  assert.equal(rows.length - 1, 30);
  const idIndex = header.indexOf('objective_id');
  const originIndex = header.indexOf('objective_origin');
  const statusIndex = header.indexOf('review_status');
  const ids = rows.slice(1).map(row => row[idIndex]);
  assert.equal(new Set(ids).size, 30);
  assert.ok(ids.every(id => /^JSS2-CS-T1-W\d{2}-\d{2}$/.test(id)));
  assert.ok(rows.slice(1).every(row => /^(authored_equivalent|authored_extension|authored_update|authored_correction)$/.test(row[originIndex])));
  assert.ok(rows.slice(1).every(row => row[statusIndex] === 'draft_pending_subject_review'));
});

test('alignment preserves the combined Week 7/8 source block and flags Week 9 conflict', () => {
  const text = readFileSync(path.join(pkg, 'JSS2_COMPUTER_STUDIES_ALIGNMENT.csv'), 'utf8');
  assert.match(text, /7-8,Number Bases/);
  assert.match(text, /9,Conversion of Number Bases/);
  assert.match(text, /WEEK 9 — BINARY ADDITION & SUBTRACTION,SCHEME_LESSON_CONFLICT/i);
  assert.match(text, /11,Revision/);
  assert.match(text, /12,Examination/);
});

test('revision and assessment are explicitly labelled as authored draft material', () => {
  const text = readFileSync(path.join(pkg, 'REVISION_AND_ASSESSMENT.md'), 'utf8');
  assert.match(text, /Authored equivalent assessment draft/);
  assert.match(text, /not an official examination paper/i);
  assert.match(text, /Answer guide/);
  assert.match(text, /Teacher review checklist/);
});

test('source extraction preserves all 94 slides and its integrity fingerprints', () => {
  const text = readFileSync(path.join(root, 'computer-studies-t1-source-extract.md'), 'utf8');
  assert.match(text, /Slides in presentation order: 94/);
  assert.match(text, /Text paragraphs\/table rows emitted: 454/);
  assert.match(text, /055791a007d36d0a3b8217821a293fcdc6874b855563ffba72649c26554ba77c/);
  assert.match(text, /## Slide 94/);
});

test('JSS2 incoming manifest covers the extracted source and every Computer Studies package artefact', () => {
  const manifest = readFileSync(path.join(root, 'manifest.sha256'), 'utf8');
  const required = [
    'computer-studies-t1-source-extract.md',
    'student_packages/computer-studies/README.md',
    'student_packages/computer-studies/VALIDATION.md',
    'student_packages/computer-studies/OBJECTIVE_REGISTER.csv',
    'student_packages/computer-studies/JSS2_COMPUTER_STUDIES_ALIGNMENT.csv',
    'student_packages/computer-studies/REVISION_AND_ASSESSMENT.md',
    ...Array.from({ length: 10 }, (_, index) =>
      `student_packages/computer-studies/${String(index + 1).padStart(2, '0')}-`
    ),
  ];
  for (const item of required) assert.ok(manifest.includes(item), `manifest missing ${item}`);
});

test('objective evidence register is complete, source-linked and starts unassessed', () => {
  const evidence = readFileSync(path.join(pkg, 'EVIDENCE_COMPLETION_REGISTER.csv'), 'utf8');
  const objective = readFileSync(path.join(pkg, 'OBJECTIVE_REGISTER.csv'), 'utf8');
  const objectiveIds = [...objective.matchAll(/^((JSS2-CS-T1-W\d{2}-\d{2})),/gm)].map(m => m[1]);
  const evidenceRows = evidence.split(/\\r?\\n/).filter(line => line.startsWith('"JSS2-'));
  const evidenceIds = [...evidence.matchAll(/^"((JSS2-CS-T1-W\d{2}-\d{2}))",/gm)].map(m => m[1]);
  assert.equal(objectiveIds.length, 30);
  assert.equal(evidenceIds.length, 30);
  assert.deepEqual(evidenceIds, objectiveIds);
  assert.equal(new Set(evidenceIds).size, 30);
  assert.match(evidence.split(/\\r?\\n/)[0], /^objective_id,topic_id,evidence_ref,lesson_file,/);
  assert.ok(evidenceRows.every(line => line.includes(',"not_assessed","draft_pending_subject_review","",""')));
  const locators = [...evidence.matchAll(/^"[^"]+","[^"]+","[^"]+","([^"]+)"/gm)].map(m => m[1]);
  assert.equal(locators.length, 30);
  for (const locator of locators) {
    assert.ok(!locator.startsWith('lessons/'), locator);
    assert.ok(readFileSync(path.join(pkg, locator), 'utf8').length > 0, locator);
  }
});
