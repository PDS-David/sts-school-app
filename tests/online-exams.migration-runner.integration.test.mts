import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require=createRequire(new URL('../backend/package.json',import.meta.url));
const {Client}=require('pg');
const connectionString=process.env.TEST_DATABASE_URL;
const backendDirectory=fileURLToPath(new URL('../backend/',import.meta.url));

// The runner must apply the COMPLETE numbered sequence. The expected versions come from
// backend/migrations itself, so a newly added migration cannot silently leave this fixture
// behind again (it previously stopped at 0018 and missed 0019 PIN/session tables and 0020).
const expectedVersions=readdirSync(new URL('../backend/migrations/',import.meta.url))
  .map((file)=>/^(\d{4})_.+\.sql$/.exec(file)?.[1])
  .filter((version):version is string=>Boolean(version))
  .sort();

test('PostgreSQL 18 migrations and JSS1 source-package activation preserve legacy topics', {
  skip:!connectionString?'TEST_DATABASE_URL is not configured (disposable PostgreSQL database required).':false,
},async()=>{
  const admin=new Client({connectionString});
  await admin.connect();
  const databaseName='online_exam_migrations_'+randomUUID().replace(/-/g,'');
  let created=false;
  let verifier:any=null;
  try{
    await admin.query('CREATE DATABASE "'+databaseName+'"');
    created=true;
    const target=new URL(connectionString);
    target.pathname='/'+databaseName;
    target.searchParams.delete('options');
    target.searchParams.delete('search_path');
    const env={...process.env,DATABASE_URL:target.toString()};
    const run=(mode:string)=>execFileSync(process.execPath,['--import','tsx','src/db/migrate.ts',mode],{
      cwd:backendDirectory,env,encoding:'utf8',stdio:['ignore','pipe','pipe'],
    });
    const freshOutput=run('--fresh');
    assert.match(freshOutput,/Fresh schema applied and baseline migration stamped\./);
    const incrementalOutput=run('--all');
    assert.match(incrementalOutput,/Applied 0013 0013_ai_class_practice\.sql/);
    assert.match(incrementalOutput,/Applied 0014 0014_formal_online_examinations\.sql/);
    assert.match(incrementalOutput,/Applied 0015 0015_online_exam_marking_confidence\.sql/);
    assert.match(incrementalOutput,/Applied 0016 0016_question_bank_subject_reviews\.sql/);
    assert.match(incrementalOutput,/Applied 0017 0017_pilot_question_provenance_locators\.sql/);
    assert.match(incrementalOutput,/Applied 0018 0018_online_exam_submission_claim_fence\.sql/);
    assert.match(incrementalOutput,/Applied 0019 0019_pin_auth_sessions\.sql/);
    assert.match(incrementalOutput,/Applied 0020 0020_pin_gate_only_for_admin_issued_credentials\.sql/);
    assert.match(incrementalOutput,/Applied 0036 0036_school_state_jurisdictions\.sql/);
    assert.match(incrementalOutput,/Applied 0037 0037_seed_jss1_social_and_citizenship_studies\.sql/);
    assert.match(incrementalOutput,/Applied 0038 0038_canonicalize_staged_jss1_crs_package_subject\.sql/);

    verifier=new Client({connectionString:target.toString()});
    await verifier.connect();
    const {rows}=await verifier.query('SELECT version,name FROM public.schema_migrations ORDER BY version');
    assert.ok(expectedVersions.length>=38&&expectedVersions[0]==='0001'&&expectedVersions.at(-1)==='0038','the numbered sequence includes the latest JSS1 subject migrations');
    assert.deepEqual(rows.map((row:any)=>row.version),expectedVersions);
    assert.equal(rows.find((row:any)=>row.version==='0013')?.name,'0013_ai_class_practice.sql');
    assert.equal(rows.find((row:any)=>row.version==='0014')?.name,'0014_formal_online_examinations.sql');
    assert.equal(rows.find((row:any)=>row.version==='0019')?.name,'0019_pin_auth_sessions.sql');
    assert.equal(rows.find((row:any)=>row.version==='0020')?.name,'0020_pin_gate_only_for_admin_issued_credentials.sql');
    assert.equal(rows.find((row:any)=>row.version==='0036')?.name,'0036_school_state_jurisdictions.sql');
    assert.equal(rows.find((row:any)=>row.version==='0037')?.name,'0037_seed_jss1_social_and_citizenship_studies.sql');
    assert.equal(rows.find((row:any)=>row.version==='0038')?.name,'0038_canonicalize_staged_jss1_crs_package_subject.sql');
    const {rows:socialSubject}=await verifier.query("SELECT id FROM public.subjects WHERE school_code='secondary' AND name='Social and Citizenship Studies'");
    assert.ok(socialSubject[0]?.id,'0037 adds Social and Citizenship Studies to the secondary subject catalogue');

    // Preserve legacy topic rows while activating the three exact JSS1 source packages.
    await verifier.query(`
      INSERT INTO topics(school_code,subject_id,class_name,title,description,curriculum_source)
      SELECT 'secondary',id,'JSS 1','Legacy sentinel: '||name,'must remain unchanged','LEGACY'
        FROM subjects
       WHERE school_code='secondary'
         AND name IN ('CRS/IRS','Physical & Health Education','Social and Citizenship Studies','English Language')
    `);
    const activationOutput=execFileSync(process.execPath,[
      '--import','tsx','src/db/importNerdcSourceMaterial.ts',
      '--apply','--activate-package','JSS1_CRS,JSS1_PHE,JSS1_SOCIAL_CITIZENSHIP',
    ],{
      cwd:backendDirectory,
      env:{...env,CONFIRM_NERDC_SOURCE_IMPORT:'I_HAVE_REVIEWED_THE_DRY_RUN'},
      encoding:'utf8',
      stdio:['ignore','pipe','pipe'],
    });
    const activation=JSON.parse(activationOutput);
    assert.equal(activation.mode,'STAGE_AND_ACTIVATE_JSS1_PACKAGES');
    assert.deepEqual(
      activation.result.activated.map((item:any)=>({source_id:item.source_id,status:item.status,linked_topic_count:item.linked_topic_count})).sort((a:any,b:any)=>a.source_id.localeCompare(b.source_id)),
      [
        {source_id:'JSS1_CRS',status:'ACTIVE',linked_topic_count:16},
        {source_id:'JSS1_PHE',status:'ACTIVE',linked_topic_count:18},
        {source_id:'JSS1_SOCIAL_CITIZENSHIP',status:'ACTIVE',linked_topic_count:29},
      ],
    );
    const {rows:activePackages}=await verifier.query(`
      SELECT source_id,status,topic_count FROM nerdc_curriculum_packages
       WHERE source_id IN ('JSS1_CRS','JSS1_PHE','JSS1_SOCIAL_CITIZENSHIP')
       ORDER BY source_id
    `);
    assert.deepEqual(activePackages,[
      {source_id:'JSS1_CRS',status:'ACTIVE',topic_count:16},
      {source_id:'JSS1_PHE',status:'ACTIVE',topic_count:18},
      {source_id:'JSS1_SOCIAL_CITIZENSHIP',status:'ACTIVE',topic_count:29},
    ]);
    const {rows:activatedTopics}=await verifier.query(`
      SELECT curriculum_source,term_id,term_label,count(*)::int AS count,
             count(*) FILTER (WHERE source_reference IS NOT NULL AND length(source_reference)>0)::int AS grounded
        FROM topics
       WHERE class_name='JSS 1' AND curriculum_source='NERDC'
       GROUP BY curriculum_source,term_id,term_label
    `);
    assert.deepEqual(activatedTopics,[{curriculum_source:'NERDC',term_id:null,term_label:null,count:63,grounded:63}]);
    const {rows:linkedTopics}=await verifier.query('SELECT count(*)::int AS count FROM nerdc_curriculum_topics WHERE topic_id IS NOT NULL');
    assert.equal(linkedTopics[0].count,63,'every staged source topic links to its canonical NERDC topic row');
    const {rows:legacySentinels}=await verifier.query(`
      SELECT title,description,curriculum_source,order_index FROM topics
       WHERE title LIKE 'Legacy sentinel:%' ORDER BY title
    `);
    assert.equal(legacySentinels.length,4,'activation does not delete legacy topic rows');
    assert.ok(legacySentinels.every((row:any)=>row.description==='must remain unchanged'&&row.curriculum_source==='LEGACY'&&row.order_index===null),
      'activation does not overwrite legacy topic content');
    const {rows:studentProjection}=await verifier.query(`
      SELECT sub.name,count(*)::int AS topic_count
        FROM topics t JOIN subjects sub ON sub.id=t.subject_id
       WHERE t.school_code='secondary' AND t.class_name='JSS 1'
         AND NOT (
           t.curriculum_source='LEGACY'
           AND EXISTS (
             SELECT 1 FROM nerdc_curriculum_packages active_package
              WHERE active_package.school_code=t.school_code
                AND active_package.class_name=t.class_name
                AND active_package.subject_name=sub.name
                AND active_package.status='ACTIVE'
           )
         )
       GROUP BY sub.name ORDER BY sub.name
    `);
    assert.deepEqual(studentProjection,[
      {name:'CRS/IRS',topic_count:16},
      {name:'English Language',topic_count:1},
      {name:'Physical & Health Education',topic_count:18},
      {name:'Social and Citizenship Studies',topic_count:29},
    ],'student topic projection exposes active NERDC topics, suppresses only their legacy rows, and preserves unrelated subjects');
    const {rows:jurisdictionTable}=await verifier.query("SELECT to_regclass('public.school_state_jurisdictions') AS table_name");
    assert.ok(jurisdictionTable[0].table_name,'0036 school jurisdiction table exists after full migration sequence');
    const {rows:objects}=await verifier.query(`
      SELECT to_regclass('public.class_practice_sets') AS practice,
             to_regclass('public.online_exams') AS exams,
             to_regclass('public.online_exam_responses') AS responses,
             to_regclass('public.question_bank_question_reviews') AS reviews,
             to_regclass('public.teacher_class_subjects') AS teacher_subject_grants
    `);
    assert.ok(objects[0].practice&&objects[0].exams&&objects[0].responses&&objects[0].reviews&&objects[0].teacher_subject_grants);
    const {rows:claimColumns}=await verifier.query(`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='online_exam_attempts'
         AND column_name='submission_claim_token'
    `);
    assert.deepEqual(claimColumns.map((row:any)=>row.column_name),['submission_claim_token']);
    const {rows:columns}=await verifier.query(`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='online_exam_responses'
         AND column_name IN ('marking_confidence','marking_details')
    `);
    assert.deepEqual(columns.map((row:any)=>row.column_name).sort(),['marking_confidence','marking_details']);

    // Authentication objects that requireAuth now depends on (0019).
    const {rows:authObjects}=await verifier.query(`
      SELECT to_regclass('public.auth_sessions') AS sessions,
             to_regclass('public.auth_login_lanes') AS lanes,
             to_regclass('public.auth_login_attempts') AS attempts
    `);
    assert.ok(authObjects[0].sessions&&authObjects[0].lanes&&authObjects[0].attempts,'0019 authentication tables exist');
    const {rows:pinColumns}=await verifier.query(`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='users'
         AND column_name IN ('must_set_pin','must_change_pw','pin_hash_version','pin_set_at')
    `);
    assert.deepEqual(pinColumns.map((row:any)=>row.column_name).sort(),['must_change_pw','must_set_pin','pin_hash_version','pin_set_at']);
    const {rows:trigger}=await verifier.query(`SELECT tgname FROM pg_trigger WHERE tgname='users_enforce_pin_state_trg' AND NOT tgisinternal`);
    assert.equal(trigger.length,1,'0019 credential-write trigger is installed');
  }finally{
    if(verifier) await verifier.end();
    if(created){
      await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',[databaseName]);
      await admin.query('DROP DATABASE IF EXISTS "'+databaseName+'" WITH (FORCE)');
    }
    await admin.end();
  }
});
