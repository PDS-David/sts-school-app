import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
function csv(line){const out=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(q&&c==='"'&&line[i+1]==='"'){v+='"';i++;}else if(c==='"')q=!q;else if(c===','&&!q){out.push(v);v='';}else v+=c;}assert.equal(q,false);out.push(v);return out;}
test('Digital Technologies: all 77 objectives and 17 topic lessons are mapped',()=>{
 const root='docs/curriculum/incoming/ss1/student_packages/digital-technologies';
 const obj=readFileSync(join(root,'OBJECTIVE_REGISTER.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
 const map=readFileSync(join(root,'SS1_DIGITAL_TECHNOLOGIES_ALIGNMENT.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
 assert.equal(obj.length,77);assert.equal(new Set(obj.map(x=>x[0])).size,77);assert.equal(map.length,17);
 for(const r of obj){assert.match(r[0],/^DT-SS1-T\d{2}-O\d{2}$/);assert.ok(existsSync(join(root,r[7])));}
 map.forEach((r,i)=>{assert.equal(Number(r[0]),i+1);assert.ok(existsSync(join(root,r[5])));assert.equal(r[6],'AUTHORED_DRAFT_NOT_APPROVED');});
});
test('Citizenship and Heritage: all 145 objectives and 34 topics are mapped',()=>{
 const root='docs/curriculum/incoming/ss1/student_packages/citizenship-and-heritage';
 const obj=readFileSync(join(root,'OBJECTIVE_REGISTER.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
 const map=readFileSync(join(root,'SS1_CITIZENSHIP_AND_HERITAGE_ALIGNMENT.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
 assert.equal(obj.length,145);assert.equal(new Set(obj.map(x=>x[0])).size,145);assert.equal(map.length,34);
 for(const r of obj){assert.match(r[0],/^CHS-SS1-T\d{2}-O\d{2}$/);assert.ok(existsSync(join(root,r[7])));}
 map.forEach((r,i)=>{assert.equal(Number(r[0]),i+1);assert.ok(existsSync(join(root,r[6])));assert.equal(r[7],'AUTHORED_DRAFT_NOT_APPROVED');});
});
test('Both core subject packages keep source and approval limitations visible',()=>{
 for(const root of ['docs/curriculum/incoming/ss1/student_packages/digital-technologies','docs/curriculum/incoming/ss1/student_packages/citizenship-and-heritage']){
  const readme=readFileSync(join(root,'README.md'),'utf8'), validation=readFileSync(join(root,'VALIDATION.md'),'utf8');
  assert.match(readme,/PENDING_APPROVAL/);assert.match(validation,/NOT YET APPROVED FOR STUDENT DELIVERY/);
 }
});


test('Core SS1 candidate packages have objective-aligned unassessed evidence registers',()=>{
 const specs=[
  ['citizenship-and-heritage',145],['digital-technologies',77],['economics',63],['food-and-nutrition',33]
 ];
 for(const [slug,count] of specs){
  const root=join('docs/curriculum/incoming/ss1/student_packages',slug);
  const objectiveLines=readFileSync(join(root,'OBJECTIVE_REGISTER.csv'),'utf8').trim().split(/\r?\n/);
  const oh=csv(objectiveLines[0]),oi=oh.indexOf('objective_id');
  assert.ok(oi>=0,slug+' missing stable objective_id');
  const objectiveRows=objectiveLines.slice(1).map(csv);
  const evidenceLines=readFileSync(join(root,'EVIDENCE_COMPLETION_REGISTER.csv'),'utf8').trim().split(/\r?\n/);
  const eh=csv(evidenceLines[0]),ei=eh.indexOf('objective_id'),li=eh.indexOf('lesson_file'),ci=eh.indexOf('completion_status'),ri=eh.indexOf('teacher_review_status');
  const evidenceRows=evidenceLines.slice(1).map(csv);
  assert.equal(objectiveRows.length,count,slug);
  assert.equal(evidenceRows.length,count,slug);
  assert.deepEqual(evidenceRows.map(r=>r[ei]),objectiveRows.map(r=>r[oi]),slug);
  assert.equal(new Set(evidenceRows.map(r=>r[ei])).size,count,slug);
  for(const row of evidenceRows){
   assert.equal(row[ci],'not_assessed',slug);
   assert.equal(row[ri],'pending_subject_lead_review',slug);
   assert.ok(existsSync(join(root,row[li])),slug+': '+row[li]);
  }
 }
});


test('Core SS1 NERDC assessment banks cover every source objective',()=>{
 const specs=[
  ['citizenship-and-heritage',145,34],['digital-technologies',77,17],['economics',63,15],['food-and-nutrition',33,7]
 ];
 for(const [slug,count,topicCount] of specs){
  const root=join('docs/curriculum/incoming/ss1/student_packages',slug);
  const obj=readFileSync(join(root,'OBJECTIVE_REGISTER.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(csv);
  const ids=obj.map(r=>r[0]);
  const bank=readFileSync(join(root,'ASSESSMENT_BANK.md'),'utf8');
  const prompts=[...bank.matchAll(/^- \[([A-Z0-9-]+)\]/gm)].map(m=>m[1]);
  assert.equal(prompts.length,count,slug);
  assert.deepEqual(prompts,ids,slug);
  assert.equal((bank.match(/^## Topic /gm)||[]).length,topicCount,slug);
  assert.match(bank,/Model answers and mark allocations: pending subject-lead verification/);
 }
});
