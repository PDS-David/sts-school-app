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
 assert.equal(ledger.filter(x=>x.classification==='CONFIRMED_SOURCE_GAP').length,18);
 assert.equal(ledger.filter(x=>x.classification==='STRUCTURE_REVIEW_REQUIRED').reduce((n,x)=>n+Number(x.unrepresented_count||0),0),4);
 assert.equal(ledger.filter(x=>x.classification==='TITLE_BODY_MISMATCH_REVIEW').reduce((n,x)=>n+Number(x.unrepresented_count||0),0),0);
 assert.ok(ledger.every(x=>/^[a-f0-9]{64}$/.test(x.source_sha256)));
 assert.ok(ledger.some(x=>x.gap_id==='ENG-T1-01' && x.source_heading_or_content==='Phonological Awareness'));
 assert.ok(ledger.some(x=>x.gap_id==='SCI-T1-07' && x.source_position==='Week 10'));
 assert.ok(ledger.some(x=>x.gap_id==='CIVIC-T3-03' && x.source_heading_or_content==='Civic Rights'));
 assert.ok(ledger.some(x=>x.gap_id==='TECH-T3-10' && x.source_heading_or_content==='Generating energy'));
 const cca=ledger.find(x=>x.gap_id==='CCA-T1-STRUCTURE');
 assert.equal(cca.unrepresented_count,'4');
 assert.equal(cca.classification,'STRUCTURE_REVIEW_REQUIRED');
 assert.match(cca.next_action,/Do not invent four lesson titles/);
 const audit=read('ALTERNATIVE_SCHEME_PRIMARY1_ARCHIVE_AUDIT_FINAL.md');
 const reconciliation=read('ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_RECONCILIATION_FINAL.md');
 assert.match(audit,/ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0/);
 assert.match(audit,/ZIP entries: 42/);assert.match(audit,/30 distinct Word document binaries/);
 assert.match(audit,/exact duplicate copies: 9/);
 assert.ok(reconciliation.includes("**77** | **58** | **80** | **80**"));
 assert.ok(reconciliation.includes("**85** | **82**"));
 assert.ok(reconciliation.includes("**First-term English:** 10 source headings vs 2 live rows"));
 assert.ok(reconciliation.includes("**First-term Basic Science:** 9 source headings vs 2 live rows"));
 assert.match(reconciliation, /\*\*First-term CCA:\*\* the source inventory records five heading occurrences vs one live row/);
 assert.ok(reconciliation.includes("**Second-term Mathematics:** five source headings are extracted and match the five live rows"));
 assert.match(reconciliation,/Third-term PHE:/);
 assert.match(reconciliation,/four-occurrence difference is therefore an aggregate structural discrepancy/);
 assert.match(reconciliation,/18 independently identified source lesson blocks/);
 assert.ok(reconciliation.includes("Week Two's **Democratic Rights** block is absent"));
 assert.ok(reconciliation.includes("Week Three's objectives and body teach **Civic Rights**"));
 assert.ok(reconciliation.includes("eight source week blocks vs seven live rows"));
 assert.ok(reconciliation.includes("week 10 `Generating energy` lesson"));
 assert.match(reconciliation,/Third-term Basic Science:/);
});
