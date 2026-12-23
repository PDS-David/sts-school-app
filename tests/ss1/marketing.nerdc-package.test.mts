import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root='docs/curriculum/incoming/ss1/student_packages/marketing';
function csv(line){const out=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(q&&c==='"'&&line[i+1]==='"'){v+='"';i++;}else if(c==='"')q=!q;else if(c===','&&!q){out.push(v);v='';}else v+=c;}assert.equal(q,false);out.push(v);return out;}
const objectives=readFileSync(join(root,'OBJECTIVE_REGISTER.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
const alignment=readFileSync(join(root,'SS1_MARKETING_ALIGNMENT.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
test('Marketing register maps all 73 objectives to lesson files',()=>{assert.equal(objectives.length,73);assert.equal(new Set(objectives.map(x=>x[0])).size,73);for(const r of objectives){assert.match(r[0],/^MKT-SS1-T\d{2}-O\d{2}$/);assert.ok(r[6]);assert.ok(existsSync(join(root,r[7])));}});
test('Marketing alignment contains all 15 topics in order',()=>{assert.equal(alignment.length,15);alignment.forEach((r,i)=>{assert.equal(Number(r[0]),i+1);assert.ok(existsSync(join(root,r[5])));assert.equal(r[6],'AUTHORED_DRAFT_NOT_APPROVED');assert.equal(r[7],'NOT_ASSIGNED_BY_NERDC_SOURCE');});});
test('Marketing objective counts reconcile to the authored register',()=>{const expected=[6,4,5,4,5,4,6,4,5,5,6,6,3,5,5];assert.equal(expected.reduce((a,b)=>a+b,0),73);expected.forEach((n,i)=>assert.equal(objectives.filter(r=>Number(r[1])===i+1).length,n));});
test('Marketing approval and source review gates remain explicit',()=>{const readme=readFileSync(join(root,'README.md'),'utf8'),validation=readFileSync(join(root,'VALIDATION.md'),'utf8');assert.match(readme,/PENDING_APPROVAL/);assert.match(validation,/NOT YET APPROVED FOR STUDENT DELIVERY/);assert.match(validation,/page-image verification/);});


test('Marketing evidence register matches all 73 objectives and lesson files',()=>{
 const evidence=readFileSync(join(root,'EVIDENCE_COMPLETION_REGISTER.csv'),'utf8').trim().split(/\r?\n/).map(csv);
 assert.equal(evidence.length-1,73);
 assert.deepEqual(evidence.slice(1).map(r=>r[0]),objectives.map(r=>r[0]));
 for(const r of evidence.slice(1)){assert.equal(r[6],'not_assessed');assert.equal(r[7],'pending_subject_lead_review');assert.ok(existsSync(join(root,r[3])),r[3]);}
});


test('Marketing assessment bank covers all objectives across 15 topics',()=>{
 const bank=readFileSync(join(root,'ASSESSMENT_BANK.md'),'utf8');
 const prompts=[...bank.matchAll(/^- \[([A-Z0-9-]+)\]/gm)].map(m=>m[1]);
 assert.deepEqual(prompts,objectives.map(r=>r[0]));
 assert.equal(prompts.length,73);
 assert.equal((bank.match(/^## Topic /gm)||[]).length,15);
 assert.match(bank,/Model answers and mark allocations: pending subject-lead verification/);
});
