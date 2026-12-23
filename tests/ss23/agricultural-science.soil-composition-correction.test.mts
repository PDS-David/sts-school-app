import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const pkg = JSON.parse(readFileSync(new URL('../../backend/src/db/ss23/subjects/agricultural-science.json', import.meta.url), 'utf8'));
const unit = pkg.units.find((item: any) => item.id === 'SUP-SS2-AGRICULTURAL-SCIENCE-T1-W01-SOIL');
const practice = new Map(unit.practice.map((item: any) => [item.id, item]));

test('NERDC soil components and approximate mineral-soil model are distinguished', () => {
  assert.match(unit.body, /NERDC.*mineral matter, organic matter, soil air and soil water/);
  assert.match(unit.body, /NERDC page does not prescribe percentage values/);
  assert.match(unit.body, /5% fraction is \*\*soil organic matter\*\*/);
  assert.match(unit.body, /not percentages prescribed by NERDC/);
  assert.match(unit.body, /school note records a different 5% label/);
});

test('authored Week 1 assessment teaches the corrected 5% organic-matter label', () => {
  const q = practice.get('AG2-T1-W01-Q05') as any;
  assert.equal(q.question_origin, 'AUTHORED_SUPPLEMENT');
  assert.match(q.answer, /5% component is soil organic matter/);
  assert.match(q.answer, /school note.*documented discrepancy/);
  assert.equal(q.marks, 5);
  assert.equal(q.marking.reduce((sum: number, row: any) => sum + row.marks, 0), q.marks);
});

test('the legacy source item remains identifiable but does not teach the disputed label as correct', () => {
  const q = practice.get('AG2-T1-W01-TH-01B') as any;
  assert.equal(q.question_origin, 'ORIGINAL_SOURCE');
  assert.match(q.answer, /NERDC curriculum lists mineral matter, organic matter, soil air and soil water/);
  assert.match(q.answer, /documented source discrepancy/);
  const sourceItem = practice.get('AG2-T1-W01-GE-02') as any;
  assert.equal(sourceItem.question_origin, 'ORIGINAL_SOURCE');
  assert.match(sourceItem.answer, /legacy school source wording only/);
  assert.match(sourceItem.answer, /5% organic matter, not living organisms/);
});

test('the correction does not bypass subject approval or package release gates', () => {
  assert.equal(pkg.package_status, 'PENDING');
  assert.equal(unit.state.content_approval, 'PENDING');
  assert.equal(unit.state.verification, 'DEFERRED');
  assert.equal(pkg.coverage.find((item: any) => item.id === 'COV-SS2-AG-T1-COMPOSITION').status, 'UNRESOLVED');
  const open = pkg.open_items.find((item: any) => item.id === 'AG2-T1-SOIL-COMPOSITION');
  assert.equal(open.blocks_delivery, true);
  assert.match(open.required_action, /Subject lead must approve/);
});
