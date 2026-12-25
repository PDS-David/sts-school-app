'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'docs', 'curriculum', 'primary1-completion');
function csv(text) {
 const rows=[];let row=[],v='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'&&text[i+1]==='"'){v+='"';i++;}else if(c==='"')q=false;else v+=c;}else if(c==='"')q=true;else if(c===','){row.push(v);v='';}else if(c==='\n'){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v='';}else v+=c;}
 if(v.length||row.length){row.push(v.replace(/\r$/,''));rows.push(row);}
 const [header,...records]=rows;return records.map(r=>Object.fromEntries(header.map((k,i)=>[k,r[i]])));
}
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('final Primary 1 former-scheme archive reconciliation has corrected source totals',()=>{
 const live=csv(read('ALTERNATIVE_SCHEME_PRIMARY1_LIVE_TOPIC_REGISTER.csv'));
 assert.equal(live.length,220);
 assert.equal(new Set(live.map(x=>x.live_subject)).size,11);
 assert.ok(live.every(x=>x.class_name==='Primary 1' && x.live_source_file && x.master_manifest_source_sha256));
 const matrix=csv(read('PRIMARY1_COVERAGE_MATRIX_FINAL.csv'));
 assert.equal(matrix.reduce((n,x)=>n+Number(x.legacy_archive_extracted_topic_headings||0),0),242);
 assert.equal(matrix.length,15);
 const ledger=csv(read('PRIMARY1_LEGACY_GAP_LEDGER.csv'));
 assert.equal(ledger.reduce((n,x)=>n+Number(x.unrepresented_count||0),0),22);
 assert.equal(ledger.filter(x=>x.classification==='CONFIRMED_SOURCE_GAP').length,8);
 assert.equal(ledger.filter(x=>x.classification==='PARTIAL_SOURCE_REFERENCE_REVIEW').reduce((n,x)=>n+Number(x.unrepresented_count||0),0),1);
 assert.equal(ledger.filter(x=>x.classification==='BUNDLED_SOURCE_BLOCK').reduce((n,x)=>n+Number(x.unrepresented_count||0),0),13);
 assert.equal(ledger.filter(x=>x.classification==='STRUCTURE_REVIEW_REQUIRED').reduce((n,x)=>n+Number(x.unrepresented_count||0),0),0);
 assert.equal(ledger.filter(x=>x.classification==='TITLE_BODY_MISMATCH_REVIEW').reduce((n,x)=>n+Number(x.unrepresented_count||0),0),0);
 assert.ok(ledger.every(x=>/^[a-f0-9]{64}$/.test(x.source_sha256)));
 assert.ok(ledger.some(x=>x.gap_id==='ENG-T1-01' && x.source_heading_or_content==='Phonological Awareness'));
 assert.ok(ledger.some(x=>x.gap_id==='SCI-T1-01' && x.classification==='CONFIRMED_SOURCE_GAP'));
 assert.ok(ledger.some(x=>x.gap_id==='SCI-T1-02' && x.classification==='PARTIAL_SOURCE_REFERENCE_REVIEW'));
 assert.ok(ledger.some(x=>x.gap_id==='CCA-T1-01' && x.source_heading_or_content==='Introduction of art'));
 assert.ok(ledger.some(x=>x.gap_id==='CIVIC-T3-01' && x.source_position==='Week 1'));
 assert.ok(ledger.some(x=>x.gap_id==='CIVIC-T3-02' && x.source_position==='Week 2'));
 assert.ok(ledger.some(x=>x.gap_id==='ENG-T1-02' && x.classification==='BUNDLED_SOURCE_BLOCK'));
 assert.ok(ledger.some(x=>x.gap_id==='SCI-T1-07' && x.classification==='BUNDLED_SOURCE_BLOCK'));
 for (const [id,title,position] of [
  ['SCI-T1-03','Types of road outside the school','Week 4/5'],
  ['SCI-T1-04','Safety along the road','Week 6'],
  ['SCI-T1-05','Safety across the road','Week 7'],
 ]) {
  const row=ledger.find(x=>x.gap_id===id);
  assert.ok(row, `${title} is recorded as a distinct source block`);
  assert.equal(row.source_heading_or_content,title);
  assert.equal(row.source_position,position);
  assert.equal(row.classification,'BUNDLED_SOURCE_BLOCK');
 }
 assert.ok(ccaOverride.includes('WEEK 4/5'));
 const basicScienceOverride=fs.readFileSync(path.join(__dirname,'..','backend','src','db','primarySourceTextOverrides.ts'),'utf8');
 assert.match(basicScienceOverride,/"sourceSha256": "71b8be03cc31d2af62acb9511a95e26ea9cc7a7a72dc35feb83d566be7a19219"/);
 assert.match(basicScienceOverride,/Week: 4&5/);
 assert.match(basicScienceOverride,/Week: 6/);
 assert.match(basicScienceOverride,/Week: 7/);
 assert.ok(ledger.some(x=>x.gap_id==='CIVIC-T3-03' && x.source_heading_or_content==='Civic Rights' && x.classification==='TITLE_BODY_MISMATCH_REVIEW'));
 assert.ok(ledger.some(x=>x.gap_id==='TECH-T3-10' && x.source_heading_or_content==='Generating energy' && x.classification==='BUNDLED_SOURCE_BLOCK'));
 for (const [id,title,position] of [
  ['CCA-T1-02','Meaning of craft','Week 4/5'],
  ['CCA-T1-03','Types of craft','Week 6/8'],
  ['CCA-T1-04','Drawing of different craft items','Week 9/10'],
 ]) {
  const row=ledger.find(x=>x.gap_id===id);
  assert.ok(row,`${title} is recorded as a separate source-backed CCA gap`);
  assert.equal(row.source_heading_or_content,title);
  assert.equal(row.source_position,position);
  assert.equal(row.classification,'CONFIRMED_SOURCE_GAP');
  assert.equal(row.unrepresented_count,'1');
 }
 const ccaOverride=fs.readFileSync(path.join(__dirname,'..','backend','src','db','primarySourceTextOverrides.ts'),'utf8');
 assert.match(ccaOverride,/"sourceSha256": "a10e6c04693f1a7a9db26634a7c6ebebb22ffc839d006bde4757574b40ddd338"/);
 assert.match(ccaOverride,/"extractedTextSha256": "e7e0eed1b81ce5bd9579202c30eab9cb0a068394d293cb8abfd8eb0148ff8698"/);
 assert.match(ccaOverride,/"recoveredWeekBlockCount": 5/);
 assert.match(ccaOverride,/Topic: Meaning of craft/);
 assert.match(ccaOverride,/Topic: Drawing of different craft items/);
 const audit=read('ALTERNATIVE_SCHEME_PRIMARY1_ARCHIVE_AUDIT_FINAL.md');
 const reconciliation=read('ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_RECONCILIATION_FINAL.md');
 assert.match(audit,/ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0/);
 assert.match(audit,/ZIP entries: 42/);assert.match(audit,/30 distinct Word document binaries/);
 assert.match(audit,/exact duplicate copies: 9/);
 assert.ok(reconciliation.includes("**77** | **58** | **80** | **80**"));
 assert.ok(reconciliation.includes("**85** | **82**"));
 assert.ok(reconciliation.includes("**First-term English:** 10 source headings vs 2 live rows"));
 assert.ok(reconciliation.includes("**First-term Basic Science:** 9 source headings vs 2 live rows"));
 assert.match(reconciliation, /\*\*First-term CCA:\*\* five source lesson blocks vs one live row/);
 assert.ok(reconciliation.includes("**Second-term Mathematics:** five source headings are extracted and match the five live rows"));
 assert.match(reconciliation,/Third-term PHE:/);
 assert.ok(reconciliation.includes('eight confirmed absent lesson blocks'));
 assert.ok(reconciliation.includes('one partial Basic Science Week 2 source reference'));
 assert.ok(reconciliation.includes('13 source blocks bundled inside existing live rows'));
 assert.ok(reconciliation.includes('Four independently headed blocks are absent from the live source reference'));
 assert.ok(reconciliation.includes('Week 4/5 **Meaning of craft**'));
 assert.ok(reconciliation.includes('Week 6/8 **Types of craft**'));
 assert.ok(reconciliation.includes('Week 9/10 **Drawing of different craft items**'));
 assert.ok(reconciliation.includes('Week 1 **Why study Civic Education** and Week 2 **Democratic Rights** are absent'));
 assert.ok(reconciliation.includes('Week 3 **Civic Rights** is present in live row 653'));
 assert.ok(reconciliation.includes("eight source week blocks vs seven live rows"));
 assert.ok(reconciliation.includes("Week 10 **Generating energy** is present at the end of live row 642's source reference"));
 assert.match(reconciliation,/Third-term Basic Science:/);
});
