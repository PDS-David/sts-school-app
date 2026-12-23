import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = 'docs/curriculum/incoming/ss1/student_packages/financial-accounting';
function csv(line) {
  const out=[]; let v=''; let q=false;
  for(let i=0;i<line.length;i++){const c=line[i];if(q&&c==='"'&&line[i+1]==='"'){v+='"';i++;}else if(c==='"'){q=!q;}else if(c===','&&!q){out.push(v);v='';}else{v+=c;}}
  assert.equal(q,false);out.push(v);return out;
}
const objectives=readFileSync(join(root,'OBJECTIVE_REGISTER.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
const alignment=readFileSync(join(root,'SS1_FINANCIAL_ACCOUNTING_ALIGNMENT.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);

test('Financial Accounting register maps all 87 source objectives to lesson files',()=>{
 assert.equal(objectives.length,87);
 assert.equal(new Set(objectives.map(r=>r[0])).size,87);
 for(const r of objectives){assert.match(r[0],/^FA-SS1-T\d{2}-O\d{2}$/);assert.ok(r[6]);assert.ok(existsSync(join(root,r[7])),r[7]);}
});
test('Financial Accounting alignment covers 17 topics in source order',()=>{
 assert.equal(alignment.length,17);
 alignment.forEach((r,i)=>{assert.equal(Number(r[0]),i+1);assert.ok(existsSync(join(root,r[5])));assert.equal(r[6],'AUTHORED_DRAFT_NOT_APPROVED');assert.equal(r[7],'NOT_ASSIGNED_BY_NERDC_SOURCE');});
});
test('per-topic objective counts agree with source crosswalk',()=>{
 const expected=[5,5,4,5,6,4,6,4,4,7,5,7,5,4,4,5,7];
 assert.equal(expected.reduce((a,b)=>a+b,0),87);
 expected.forEach((n,i)=>assert.equal(objectives.filter(r=>Number(r[1])===i+1).length,n));
});
test('package remains pending formal approval and source reconciliation',()=>{
 const readme=readFileSync(join(root,'README.md'),'utf8'), validation=readFileSync(join(root,'VALIDATION.md'),'utf8');
 assert.match(readme,/PENDING_APPROVAL/);assert.match(validation,/NOT YET APPROVED FOR STUDENT DELIVERY/);assert.match(validation,/legacy source aliases/);
});


test('Financial Accounting evidence register matches all 87 objectives and lesson files',()=>{
 const evidence=readFileSync(join(root,'EVIDENCE_COMPLETION_REGISTER.csv'),'utf8').trim().split(/\r?\n/).map(csv);
 assert.equal(evidence.length-1,87);
 assert.deepEqual(evidence.slice(1).map(r=>r[0]),objectives.map(r=>r[0]));
 for(const r of evidence.slice(1)){assert.equal(r[6],'not_assessed');assert.equal(r[7],'pending_subject_lead_review');assert.ok(existsSync(join(root,r[3])),r[3]);}
});


test('Financial Accounting assessment bank covers all objectives across 17 topics',()=>{
 const bank=readFileSync(join(root,'ASSESSMENT_BANK.md'),'utf8');
 const prompts=[...bank.matchAll(/^- \[([A-Z0-9-]+)\]/gm)].map(m=>m[1]);
 assert.deepEqual(prompts,objectives.map(r=>r[0]));
 assert.equal(prompts.length,87);
 assert.equal((bank.match(/^## Topic /gm)||[]).length,17);
 assert.match(bank,/Model answers and mark allocations: pending subject-lead verification/);
});
