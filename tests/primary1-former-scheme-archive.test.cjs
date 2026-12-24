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
 assert.equal(matrix.reduce((n,x)=>n+Number(x.legacy_archive_extracted_topic_headings||0),0),230);
 assert.equal(matrix.length,15);
 const extraction=JSON.parse(fs.readFileSync(path.join(__dirname,'..','artifacts','primary1-source-extraction','primary1-source-extraction.json'),'utf8'));
 assert.equal(extraction.archive_sha256,'ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0');
 assert.equal(extraction.outer_entry_count,42);
 assert.equal(extraction.nested_term_archive_count,3);
 assert.equal(extraction.outer_document_count,39);
 assert.equal(extraction.outer_unique_document_count,30);
 assert.equal(extraction.outer_duplicate_document_count,9);
 assert.equal(extraction.unique_document_count,30);
 assert.equal(extraction.documents.length,30);
 assert.equal(extraction.outer_document_members.length,39);
 const audit=read('ALTERNATIVE_SCHEME_PRIMARY1_ARCHIVE_AUDIT_FINAL.md');
 const reconciliation=read('ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_RECONCILIATION_FINAL.md');
 assert.match(audit,/ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0/);
 assert.match(audit,/ZIP entries: 42/);assert.match(audit,/30 distinct document binaries/);
 assert.match(audit,/nine exact duplicate copies/);
 assert.match(reconciliation,/\*\*77\*\* \| \*\*58\*\* \| \*\*75\*\*/);
 assert.match(reconciliation,/First-term English: 10 source headings vs 2 live rows/);
 assert.match(reconciliation,/First-term Basic Science: 9 source headings vs 2 live rows/);
 assert.match(reconciliation,/First-term CCA: 5 source headings vs 1 live row/);
 assert.match(reconciliation,/second-term Mathematics file is present but no usable text was extracted/);
 assert.match(reconciliation,/third-term PHE content/);
});
