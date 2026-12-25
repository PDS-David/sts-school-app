'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'docs', 'curriculum', 'primary1-completion');
function csv(text) {
  const rows=[]; let row=[], value='', quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){value+='"';i++;}else if(c==='"')quoted=false;else value+=c;}else if(c==='"')quoted=true;else if(c===','){row.push(value);value='';}else if(c==='\n'){row.push(value.replace(/\r$/,''));rows.push(row);row=[];value='';}else value+=c;}
  if(value.length||row.length){row.push(value.replace(/\r$/,''));rows.push(row);}
  const [header,...records]=rows;
  return records.map(record=>Object.fromEntries(header.map((key,index)=>[key,record[index]])));
}
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('Primary 1 NERDC source register covers 13 bundles and 178 ordered topics',()=>{
 const sources=csv(read('NERDC_PRIMARY1_SOURCE_INVENTORY.csv'));
 const topics=csv(read('NERDC_PRIMARY1_TOPIC_REGISTER.csv'));
 assert.equal(sources.length,13); assert.equal(topics.length,178);
 assert.equal(sources.reduce((n,x)=>n+Number(x.topic_count),0),178);
 assert.equal(new Set(sources.map(x=>x.subject)).size,13);
 assert.ok(topics.every(x=>x.term_allocation==='NOT_SPECIFIED'));
 for(const source of sources){const rows=topics.filter(x=>x.source_id===source.source_id);assert.equal(rows.length,Number(source.topic_count));assert.deepEqual(rows.map(x=>Number(x.sequence)),rows.map((_,i)=>i+1));}
});
test('choice groups and optional Arabic remain distinct',()=>{
 const sources=csv(read('NERDC_PRIMARY1_SOURCE_INVENTORY.csv'));
 assert.deepEqual(sources.filter(x=>x.choice_group==='NIGERIAN_LANGUAGE').map(x=>x.choice_option).sort(),['HAUSA','IGBO','YORUBA']);
 assert.deepEqual(sources.filter(x=>x.choice_group==='RELIGIOUS_STUDY').map(x=>x.choice_option).sort(),['CRS','ISLAMIC_STUDIES']);
 assert.equal(sources.filter(x=>x.requirement==='OPTIONAL').length,1);
 assert.equal(sources.find(x=>x.requirement==='OPTIONAL').source_id,'P1_ARABIC');
});
test('legacy alternative-scheme evidence remains separate and reconciled',()=>{
 const sources=csv(read('ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_INVENTORY.csv'));
 const coverage=csv(read('ALTERNATIVE_SCHEME_PRIMARY1_COVERAGE.csv'));
 assert.equal(sources.length,39);
 assert.equal(coverage.reduce((n,x)=>n+Number(x.live_topic_rows),0),220);
 assert.equal(new Set(coverage.map(x=>x.subject)).size,11);
 const matrix=csv(read('PRIMARY1_COVERAGE_MATRIX.csv'));
 assert.equal(matrix.length,15);
 assert.equal(matrix.reduce((n,x)=>n+Number(x.legacy_live_topics||0),0),220);
 assert.equal(matrix.reduce((n,x)=>n+Number(x.legacy_source_hash_rows||0),0),39);
});


test('each source bundle matches its registered hash, subject identity and complete topic blocks',()=>{
 const sources=csv(read('NERDC_PRIMARY1_SOURCE_INVENTORY.csv'));
 const topics=csv(read('NERDC_PRIMARY1_TOPIC_REGISTER.csv'));
 for(const source of sources){
  const bundle=JSON.parse(fs.readFileSync(path.join(__dirname,'..','docs','curriculum','nerdc-source-material',source.source_id+'.json'),'utf8'));
  assert.equal(bundle.source_id,source.source_id);
  assert.equal(bundle.class,'Primary 1');
  assert.equal(bundle.subject,source.subject);
  assert.equal(bundle.binary_sha256,source.binary_sha256);
  assert.equal(bundle.topic_count,Number(source.topic_count));
  assert.equal(bundle.topics.length,Number(source.topic_count));
  const registered=topics.filter(x=>x.source_id===source.source_id);
  for(let i=0;i<bundle.topics.length;i++){
   const topic=bundle.topics[i], row=registered[i];
   assert.equal(row.topic_title,topic.topic);
   assert.ok(topic.pdf_learning_outcome && topic.pdf_learning_outcome.trim());
   assert.ok(topic.source_material && topic.source_material.trim());
  }
 }
});

test('Primary 1 student topic discovery and AI lesson/practice paths retain class and school isolation',()=>{
 const route=fs.readFileSync(path.join(__dirname,'..','backend','src','routes','learning.ts'),'utf8');
 const subjects=route.slice(route.indexOf("router.get('/subjects'"),route.indexOf("router.get('/topics'"));
 assert.match(subjects,/requireRole\('student'\)/);
 assert.match(subjects,/t\.school_code=\$1/);
 assert.match(subjects,/t\.class_name IS NULL OR t\.class_name=\$2/);
 const topics=route.slice(route.indexOf("router.get('/topics'"),route.indexOf('// ── Topic assets'));
 assert.match(topics,/viewerClasses/);
 assert.match(topics,/subject_id/);
 assert.match(topics,/term_label/);
 assert.match(topics,/studentTopicPreview/);
 assert.match(topics,/source_reference: _sourceReference, source_file: _sourceFile/);
 const lessonStart=route.indexOf("router.post('/topics/:id/lesson'");
 const progressStart=route.indexOf("router.post('/topics/:id/progress'",lessonStart);
 const lesson=route.slice(lessonStart,progressStart);
 assert.notEqual(lessonStart,-1);
 assert.match(lesson,/resolveAuthenticatedStudent/);
 assert.match(lesson,/student\.school_code/);
 assert.match(lesson,/getOrGenerateCurriculumLesson/);
 assert.match(lesson,/curriculumTeachingSource\(topic\.source_reference\)/);
 assert.match(lesson,/sourceMaterial: lessonSourceMaterial/);
 assert.match(lesson,/const lessonSourceMaterial = p2RevisionTopic/);
 assert.match(lesson,/groundingSource \|\| topic\.description \|\| null/);
 assert.match(lesson,/generatedLesson\.practice_questions/);
 const subjectsScreen=fs.readFileSync(path.join(__dirname,'..','mobile','src','screens','student','StudentLearningScreen.tsx'),'utf8');
 const topicScreen=fs.readFileSync(path.join(__dirname,'..','mobile','src','screens','SubjectTopicsScreen.tsx'),'utf8');
 const detailScreen=fs.readFileSync(path.join(__dirname,'..','mobile','src','screens','TopicDetailScreen.tsx'),'utf8');
 assert.match(subjectsScreen,/api\.get\('\/learning\/subjects'\)/);
 assert.match(topicScreen,/api\.get\(\`\/learning\/topics\?subject_id=\$\{subjectId\}\`\)/);
 assert.match(detailScreen,/api\.post\(\`\/learning\/topics\/\$\{topic\.id\}\/lesson\`/);
 const practice=fs.readFileSync(path.join(__dirname,'..','backend','src','routes','classPractice.ts'),'utf8');
 assert.match(practice,/buildStudentPracticeContext/);
 assert.match(practice,/curriculum_generated_lessons/);
 assert.match(practice,/student\.school_code !== req\.user!\.school_code/);
});


test('original Primary 1 former-scheme ZIP is fingerprinted and final source/live discrepancies are explicit',()=>{
 const matrix=csv(read('PRIMARY1_COVERAGE_MATRIX_FINAL.csv'));
 assert.equal(matrix.reduce((n,x)=>n+Number(x.legacy_archive_extracted_topic_headings||0),0),242);
 const audit=read('ALTERNATIVE_SCHEME_PRIMARY1_ARCHIVE_AUDIT_FINAL.md');
 const reconciliation=read('ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_RECONCILIATION_FINAL.md');
 assert.match(audit,/ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0/);
 assert.match(audit,/ZIP entries: 42/);
 assert.match(audit,/30 distinct Word document binaries/);
 assert.match(audit,/exact duplicate copies: 9/);
 assert.ok(reconciliation.includes("**77** | **58** | **80** | **80**"));
 assert.ok(reconciliation.includes("**85** | **82**"));
 assert.ok(reconciliation.includes("**First-term English:** 10 source headings vs 2 live rows"));
 assert.ok(reconciliation.includes("**First-term Basic Science:** 9 source headings vs 2 live rows"));
 assert.match(reconciliation, /\*\*First-term CCA:\*\* five source lesson blocks vs one live row/);
 assert.match(reconciliation,/Third-term PHE:/);
 assert.match(reconciliation,/Third-term Basic Science:/);
});


test('Primary 1 original archive extraction independently verifies all outer duplicate document copies',()=>{
 const extraction=JSON.parse(fs.readFileSync(path.join(__dirname,'..','artifacts','primary1-source-extraction','primary1-source-extraction.json'),'utf8'));
 for(const filename of ['PRY 1 MATHS  3rd term.doc','PRY 1 Basci tech. third term.doc','PRY 1 Civic 3rd term.doc','PRY 1 BASIC SCI.doc','PRY 1 A BASIC SCI.doc']) { const visualSource=path.join(__dirname,'..','artifacts','primary1-source-extraction','source-binaries',filename); assert.ok(fs.statSync(visualSource).size>0,'original source retained for visual review: '+filename); }
 assert.equal(extraction.archive_sha256,'ef1f88a36002a621357191f7a8d6a3e839c5ac4db021604bcb59f3237ce637b0');
 assert.equal(extraction.outer_entry_count,42);
 assert.equal(extraction.nested_term_archive_count,3);
 assert.equal(extraction.outer_document_count,39);
 assert.equal(extraction.outer_unique_document_count,30);
 assert.equal(extraction.outer_duplicate_document_count,9);
 assert.equal(extraction.outer_document_members.length,39);
 assert.equal(extraction.unique_document_count,30);
 assert.equal(extraction.documents.length,30);
 assert.equal(extraction.nested_duplicate_document_count,0);
 assert.ok(extraction.documents.every(x=>x.text && x.text.length>0));
});


test('corrected Primary 1 source counts are backed by extracted Mathematics and Basic Science documents',()=>{
 const extraction=JSON.parse(fs.readFileSync(path.join(__dirname,'..','artifacts','primary1-source-extraction','primary1-source-extraction.json'),'utf8'));
 const docs=new Map(extraction.documents.map(x=>[x.basename,x.text]));
 const math=docs.get('PRY 1 MATHS 2ND TERM.doc').replace(/\s+/g,' ').toLowerCase();
 for(const heading of ['Measurement of Capacity','Topic: Area','Topic: Three dimensional shapes','Topic: Two dimensional shapes','Topic: Data collection']) assert.ok(math.includes(heading.replace(/\s+/g,' ').toLowerCase()),heading);
 for(const name of ['PRY 1 BASIC SCI.doc','PRY 1 A BASIC SCI.doc']) { const weeks=[...docs.get(name).matchAll(/WEEK\s*(1&2|4-5|6-7|8-10)/gi)].map(x=>x[1].replace(/\s+/g,'')); assert.deepEqual([...new Set(weeks)],['1&2','4-5','8-10'],name); }
 assert.match(docs.get('PRY 1 PHE 3RD TERM.doc'),/SUBJECT: Computer Studies/);
 const inventory=csv(read('ALTERNATIVE_SCHEME_PRIMARY1_SOURCE_INVENTORY.csv'));
 const phe=inventory.find(x=>x.basename==='PRY 1 PHE 3RD TERM.doc');
 const ict=inventory.find(x=>x.basename==='PRY 1 ICT  3rd term.doc');
 assert.ok(phe && ict);
 assert.notEqual(phe.sha256,ict.sha256,'PHE-labelled and ICT files are distinct binaries, not byte-identical duplicates');
});
