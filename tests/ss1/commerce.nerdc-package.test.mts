import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = 'docs/curriculum/incoming/ss1/student_packages/commerce';

function parseCsvLine(line) {
  const fields = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted && ch === '"' && line[i + 1] === '"') {
      value += '"';
      i += 1;
    } else if (ch === '"') {
      quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      fields.push(value);
      value = '';
    } else {
      value += ch;
    }
  }
  fields.push(value);
  assert.equal(quoted, false);
  return fields;
}

const objectiveLines = readFileSync(join(root, 'OBJECTIVE_REGISTER.csv'), 'utf8').trim().split(/\r?\n/);
const alignmentLines = readFileSync(join(root, 'SS1_COMMERCE_ALIGNMENT.csv'), 'utf8').trim().split(/\r?\n/);
const objectives = objectiveLines.slice(1).map(parseCsvLine);
const alignment = alignmentLines.slice(1).map(parseCsvLine);

test('Commerce register contains all 143 source objectives with unique stable IDs', () => {
  assert.equal(objectives.length, 143);
  assert.equal(new Set(objectives.map(row => row[0])).size, 143);
  for (const row of objectives) {
    assert.match(row[0], /^COM-SS1-T\d{2}-O\d{2}$/);
    assert.ok(row[2].length > 0);
    assert.ok(Number(row[3]) >= 13 && Number(row[3]) <= 39);
    assert.ok(Number(row[4]) >= 1 && Number(row[4]) <= 27);
    assert.ok(row[6].length > 0);
    assert.ok(existsSync(join(root, row[7])), 'missing lesson: ' + row[7]);
  }
});

test('Commerce alignment contains all 27 ordered topics and lesson files', () => {
  assert.equal(alignment.length, 27);
  alignment.forEach((row, index) => {
    assert.equal(Number(row[0]), index + 1);
    assert.ok(row[1].length > 0);
    assert.ok(existsSync(join(root, row[5])), 'missing lesson: ' + row[5]);
    assert.equal(row[6], 'AUTHORED_DRAFT_NOT_APPROVED');
    assert.equal(row[7], 'NOT_ASSIGNED_BY_NERDC_SOURCE');
  });
});

test('per-topic objective counts reconcile to the inspected NERDC source pages', () => {
  const expected = [6,5,4,5,6,6,6,5,5,5,5,6,6,5,6,5,5,6,6,4,5,6,4,5,6,5,5];
  assert.equal(expected.reduce((sum, n) => sum + n, 0), 143);
  expected.forEach((count, index) => {
    assert.equal(objectives.filter(row => Number(row[1]) === index + 1).length, count);
  });
});

test('package keeps approval and legacy-source reconciliation gates explicit', () => {
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const validation = readFileSync(join(root, 'VALIDATION.md'), 'utf8');
  assert.match(readme, /PENDING_APPROVAL/);
  assert.match(readme, /No term\/week allocation has been invented/);
  assert.match(validation, /AUTHORED_DRAFT_COMPLETE — NOT YET APPROVED FOR STUDENT DELIVERY/);
  assert.match(validation, /legacy Commerce package/);
});


test('Commerce evidence register matches all 143 objectives and lesson files',()=>{
 const evidence=readFileSync(join(root,'EVIDENCE_COMPLETION_REGISTER.csv'),'utf8').trim().split(/\r?\n/).map(parseCsvLine);
 assert.equal(evidence.length-1,143);
 assert.deepEqual(evidence.slice(1).map(r=>r[0]),objectives.map(r=>r[0]));
 for(const r of evidence.slice(1)){assert.equal(r[6],'not_assessed');assert.equal(r[7],'pending_subject_lead_review');assert.ok(existsSync(join(root,r[3])),r[3]);}
});


test('Commerce assessment bank covers every objective across all 27 topics',()=>{
 const bank=readFileSync(join(root,'ASSESSMENT_BANK.md'),'utf8');
 const prompts=[...bank.matchAll(/^- \[([A-Z0-9-]+)\]/gm)].map(m=>m[1]);
 assert.deepEqual(prompts,objectives.map(r=>r[0]));
 assert.equal(prompts.length,143);
 assert.equal((bank.match(/^## Topic /gm)||[]).length,27);
 assert.match(bank,/Model answers and mark allocations: pending subject-lead verification/);
});
