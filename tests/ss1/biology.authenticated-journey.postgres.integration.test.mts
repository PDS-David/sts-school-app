import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer as createHttpServer } from 'node:http';

const require=createRequire(new URL('../../backend/package.json',import.meta.url));
const pg=require('pg');
const connectionString=process.env.TEST_DATABASE_URL;

const generatedLessonFixture={
  title:'Biology: Characteristics of Living Things',
  introduction:'Living organisms share several important characteristics that distinguish them from non-living things. This lesson explains those characteristics and how they can be recognised in familiar organisms.',
  sections:[
    {heading:'Organisation and nutrition',content:'Living things have an organised structure, from cells to larger systems. They obtain or make nutrients that provide materials and energy needed for growth, repair and normal life processes.'},
    {heading:'Respiration, growth and response',content:'Living organisms release energy from nutrients through respiration. They grow and develop, respond to changes in their surroundings, remove waste products and reproduce to continue their species.'},
  ],
  summary:'Living things are organised and carry out nutrition, respiration, growth, response, excretion and reproduction. These characteristics are considered together when identifying living organisms.',
  practice_questions:[
    {stem:'Which characteristic describes the release of energy from food?',options:[{key:'A',text:'Respiration'},{key:'B',text:'Excretion'},{key:'C',text:'Sensitivity'},{key:'D',text:'Reproduction'}],correct_keys:['A'],explanation:'Respiration releases usable energy from nutrients for the activities of living cells.'},
    {stem:'Which process removes metabolic waste from an organism?',options:[{key:'A',text:'Growth'},{key:'B',text:'Excretion'},{key:'C',text:'Sensitivity'},{key:'D',text:'Nutrition'}],correct_keys:['B'],explanation:'Excretion removes metabolic waste products that could otherwise accumulate in the organism.'},
    {stem:'What does sensitivity describe in a living organism?',options:[{key:'A',text:'Increase in size'},{key:'B',text:'Making food'},{key:'C',text:'Detecting and responding to change'},{key:'D',text:'Producing offspring'}],correct_keys:['C'],explanation:'Sensitivity is the ability to detect and respond to changes in the internal or external environment.'},
    {stem:'Which characteristic allows a species to continue across generations?',options:[{key:'A',text:'Excretion'},{key:'B',text:'Respiration'},{key:'C',text:'Nutrition'},{key:'D',text:'Reproduction'}],correct_keys:['D'],explanation:'Reproduction produces offspring and enables a species to continue across generations.'},
    {stem:'Which statement best describes growth in living things?',options:[{key:'A',text:'A lasting increase in size and dry mass'},{key:'B',text:'A temporary movement'},{key:'C',text:'Removal of waste'},{key:'D',text:'Detection of light'}],correct_keys:['A'],explanation:'Growth is a lasting increase in size and dry mass through cell growth and cell division.'},
  ],
};

test('approved SS1 Biology authenticated student journey: access, generation, practice marking, progress isolation and retrieval',
  {skip:!connectionString?'TEST_DATABASE_URL is not configured (dedicated disposable PostgreSQL database required).':false},
  async()=>{
    const client=new pg.Client({connectionString});
    await client.connect();
    const schema='ss1_biology_it_'+randomUUID().replace(/-/g,'');
    let pool:any=null, appServer:any=null, providerServer:any=null;
    let ownsSettings=false, ownsRateLimit=false;
    const providerRequests:any[]=[];
    const usageEvents:any[]=[];
    const originalLog=console.log;
    try{
      await client.query('CREATE SCHEMA '+schema);
      await client.query('SET search_path TO '+schema);
      const settings=await client.query("SELECT to_regclass('public.learning_access_settings') AS name");
      if(!settings.rows[0].name){
        await client.query('CREATE TABLE public.learning_access_settings(id INTEGER PRIMARY KEY,free_launch_mode BOOLEAN,term_pin_enforced BOOLEAN,curriculum_sequence_enforced BOOLEAN)');
        ownsSettings=true;
      }
      await client.query('INSERT INTO public.learning_access_settings(id,free_launch_mode,term_pin_enforced,curriculum_sequence_enforced) VALUES(1,true,false,false) ON CONFLICT(id) DO UPDATE SET free_launch_mode=true,term_pin_enforced=false,curriculum_sequence_enforced=false');
      const rate=await client.query("SELECT to_regclass('public.rate_limit_counters') AS name");
      if(!rate.rows[0].name){
        await client.query('CREATE TABLE public.rate_limit_counters(namespace TEXT NOT NULL,key_hash TEXT NOT NULL,total_hits INTEGER NOT NULL,reset_at TIMESTAMPTZ NOT NULL,updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(namespace,key_hash))');
        ownsRateLimit=true;
      }
      await client.query("CREATE TABLE users(id UUID PRIMARY KEY,username TEXT NOT NULL,role TEXT NOT NULL,school_code TEXT,assigned_class TEXT,assigned_class_names TEXT[] DEFAULT '{}',can_manage_all_schools BOOLEAN DEFAULT false,is_active BOOLEAN DEFAULT true,access_expires_at TIMESTAMPTZ,revocation_reason TEXT,pending_admin_review BOOLEAN DEFAULT false,must_set_pin BOOLEAN DEFAULT false,must_change_pw BOOLEAN DEFAULT false)");
      await client.query('CREATE TABLE students(id UUID PRIMARY KEY,user_id UUID NOT NULL,school_code TEXT NOT NULL,class_name TEXT NOT NULL,deleted_at TIMESTAMPTZ)');
      await client.query('CREATE TABLE teacher_subjects(user_id UUID,subject_id INTEGER)');
      await client.query('CREATE TABLE classes(id INTEGER PRIMARY KEY,school_code TEXT,name TEXT)');
      await client.query('CREATE TABLE teacher_class_subjects(user_id UUID,class_id INTEGER,subject_id INTEGER)');
      await client.query('CREATE TABLE auth_sessions(id UUID PRIMARY KEY,user_id UUID NOT NULL,revoked_at TIMESTAMPTZ,expires_at TIMESTAMPTZ)');
      await client.query(`CREATE TABLE student_curriculum_lesson_progress(student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,lesson_key TEXT NOT NULL,class_name TEXT NOT NULL,subject_name TEXT NOT NULL,term_label TEXT NOT NULL,lesson_title TEXT NOT NULL,completed_at TIMESTAMPTZ NULL,practice_attempts JSONB NOT NULL DEFAULT '[]'::jsonb,weak_areas JSONB NOT NULL DEFAULT '[]'::jsonb,PRIMARY KEY(student_id,lesson_key))`);
      await client.query('CREATE TABLE curriculum_generated_lessons(cache_key TEXT PRIMARY KEY,topic_id INTEGER,class_name TEXT NOT NULL,subject_name TEXT NOT NULL,term_label TEXT NOT NULL,topic_title TEXT NOT NULL,context_sha256 TEXT NOT NULL,lesson_json JSONB NOT NULL,generator_version TEXT NOT NULL,generated_at TIMESTAMPTZ NOT NULL,updated_at TIMESTAMPTZ NOT NULL)');

      const studentA=randomUUID(),studentB=randomUUID(),studentC=randomUUID();
      const userA=randomUUID(),userB=randomUUID(),userC=randomUUID();
      await client.query("INSERT INTO users(id,username,role,school_code,is_active) VALUES($1,$2,'student','secondary',true),($3,$4,'student','secondary',true),($5,$6,'student','secondary',true)",
        [userA,'biology-learner-a',userB,'biology-learner-b',userC,'unauthorized-jss3-learner']);
      await client.query("INSERT INTO students(id,user_id,school_code,class_name) VALUES($1,$2,'secondary','SS 1'),($3,$4,'secondary','SS 1'),($5,$6,'secondary','JSS 3')",
        [studentA,userA,studentB,userB,studentC,userC]);

      const dbUrl=new URL(connectionString);
      dbUrl.searchParams.set('options','-c search_path='+schema+',public');
      process.env.DATABASE_URL=dbUrl.toString();
      process.env.JWT_SECRET='ss1-biology-journey-test-secret';
      process.env.JWT_REFRESH_SECRET='ss1-biology-journey-refresh-secret';
      process.env.FREE_LAUNCH_MODE='true';
      process.env.NODE_ENV='test';
      process.env.GEMINI_API_KEY='';
      providerServer=createHttpServer(async(req:any,res:any)=>{
        let raw='';
        for await (const chunk of req) raw+=chunk;
        const body=JSON.parse(raw||'{}');
        providerRequests.push({path:req.url,task:body.task,prompt:body.prompt});
        if(req.method==='POST' && req.url==='/generate' && body.task==='curriculum-lesson'){
          res.writeHead(200,{'content-type':'application/json'});
          res.end(JSON.stringify({text:JSON.stringify(generatedLessonFixture)}));
        }else{
          res.writeHead(503,{'content-type':'application/json'});
          res.end(JSON.stringify({error:'Only curriculum lesson generation is enabled in this test adapter.'}));
        }
      });
      providerServer.listen(0);
      await new Promise(resolve=>providerServer.once('listening',resolve));
      process.env.AI_AGENT_SERVICE_URL='http://127.0.0.1:'+providerServer.address().port;

      const express=require('express');
      const [{default:learningRouter},{signAccess},{pool:databasePool},{listStudentSs1Lessons}]=await Promise.all([
        import('../../backend/src/routes/learning.ts'),
        import('../../backend/src/utils/jwt.ts'),
        import('../../backend/src/db/pool.ts'),
        import('../../backend/src/db/ss1/studentDelivery.ts'),
      ]);
      pool=databasePool;

      const packageBytes=await readFile(new URL('../../backend/src/db/ss1/subjects/biology.json',import.meta.url));
      const gitBlobSha=createHash('sha1').update(Buffer.concat([Buffer.from('blob '+packageBytes.length+'\0'),packageBytes])).digest('hex');
      assert.equal(gitBlobSha,'7595aee193c4bf1d38aa276a854821cff90ea8e3','the runtime Biology package must be the exact approved Git blob');
      const approval=JSON.parse(await readFile(new URL('../../docs/curriculum/approvals/SS1_BIOLOGY_01219f42_OWNER_APPROVAL.json',import.meta.url),'utf8'));
      assert.equal(approval.package_commit,'01219f42d126f0f0c3bfcedca4189746d568f7df');
      assert.equal(approval.package_blob_sha,gitBlobSha);
      assert.equal(approval.approver,'DDD');
      assert.equal(approval.approver_role,'Global Admin');
      assert.equal(approval.decision,'APPROVED_FOR_STUDENT_DELIVERY');

      const packageLesson=listStudentSs1Lessons('Biology')[0];
      assert.ok(packageLesson,'the approved Biology package exposes at least one implemented student lesson');
      assert.equal(packageLesson.canonical_subject,'Biology');
      assert.equal(packageLesson.class_name,'SS 1');
      assert.equal(packageLesson.state.content_approval,'APPROVED');

      const app=express();
      app.use(express.json());
      app.use('/learning',learningRouter);
      appServer=app.listen(0);
      await new Promise(resolve=>appServer.once('listening',resolve));
      const base='http://127.0.0.1:'+appServer.address().port;
      const token=(id:string,username:string)=>signAccess({id,username,role:'student',school_code:'secondary',assigned_class:null,assigned_class_names:[],can_manage_all_schools:false});
      const tokens={a:token(userA,'biology-learner-a'),b:token(userB,'biology-learner-b'),c:token(userC,'unauthorized-jss3-learner')};
      const request=async(path:string,method='GET',auth=tokens.a,body?:any)=>{
        const response=await fetch(base+path,{method,headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});
        const data=await response.json();
        return {status:response.status,data};
      };

      console.log= (...args:any[])=>{
        if(args[0]==='[AI Usage]' && typeof args[1]==='string'){
          try{usageEvents.push(JSON.parse(args[1]));}catch{}
        }
        originalLog(...args);
      };
      const list=await request('/learning/ss1/lessons?subject_name=Biology');
      assert.equal(list.status,200);
      const listed=list.data.lessons.find((item:any)=>item.id===packageLesson.id);
      assert.ok(listed,'authenticated SS1 student can access approved Biology topic');
      assert.equal(listed.locked,false);
      const detail=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id));
      assert.equal(detail.status,200);
      assert.equal(detail.data.lesson.title,packageLesson.title);
      assert.ok(detail.data.lesson.body.length>0);
      assert.ok(detail.data.lesson.objectives.length>0);

      // Answer keys stay server-side; the student receives only stems/options until submission.
      const generated=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id)+'/generate','POST');
      assert.equal(generated.status,200);
      assert.equal(generated.data.ok,true);
      assert.equal(generated.data.cached,false);
      assert.equal(generated.data.lesson.practice_questions.length,5);
      assert.ok(generated.data.lesson.sections.length>=2);
      assert.ok(generated.data.lesson.practice_questions.every((question:any)=>
        question.correct_keys === undefined && question.explanation === undefined
      ),'answer keys and explanations are not exposed before server marking');
      assert.equal(providerRequests.length,1);
      assert.equal(providerRequests[0].task,'curriculum-lesson');
      assert.match(providerRequests[0].prompt,/Class: SS 1[\s\S]*Subject: Biology/);
      assert.equal(usageEvents.some(event=>event.provider==='shared-agent-service' && event.feature==='curriculum-lesson'),true);

      const questions=generatedLessonFixture.practice_questions;
      const selected=Object.fromEntries(questions.map((question:any,index:number)=>[
        index,
        index===0 ? question.correct_keys[0] : question.options.find((option:any)=>!question.correct_keys.includes(option.key)).key,
      ]));
      const marked=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id)+'/practice','POST',tokens.a,{answers:selected});
      assert.equal(marked.status,200);
      assert.equal(marked.data.submitted,true);
      assert.equal(marked.data.score,1);
      assert.equal(marked.data.total,5);
      assert.equal(marked.data.percentage,20);
      assert.equal(marked.data.results.length,5);
      assert.ok(marked.data.results.every((result:any)=>result.explanation.length>=8));
      assert.equal(marked.data.weak_areas.length,4);
      const afterPractice=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id));
      assert.equal(afterPractice.status,200);
      assert.equal(afterPractice.data.lesson.completed,false,'practice does not falsely mark the lesson complete');
      assert.equal(afterPractice.data.lesson.practice_attempts.length,1);
      assert.equal(afterPractice.data.lesson.practice_attempts[0].score,1);
      assert.equal(afterPractice.data.lesson.weak_areas.length,4);

      const saved=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id)+'/progress','POST');
      assert.equal(saved.status,200);
      assert.equal(saved.data.completed,true);
      const retrieved=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id));
      assert.equal(retrieved.status,200);
      assert.equal(retrieved.data.lesson.completed,true,'the first student progress is persisted and retrieved');
      assert.equal(retrieved.data.lesson.practice_attempts.length,1,'server-marked practice history is retrieved with progress');
      assert.equal(retrieved.data.lesson.weak_areas.length,4,'weak-area analysis is persisted and retrieved');

      const otherLearner=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id),'GET',tokens.b);
      assert.equal(otherLearner.status,200,'a second rostered SS1 learner may read the same approved curriculum');
      assert.equal(otherLearner.data.lesson.completed,false,'the second learner cannot retrieve the first learner progress');
      assert.equal(otherLearner.data.lesson.practice_attempts.length,0,'practice attempts are isolated by student');
      assert.equal(otherLearner.data.lesson.weak_areas.length,0,'weak areas are isolated by student');
      const otherList=await request('/learning/ss1/lessons?subject_name=Biology','GET',tokens.b);
      assert.equal(otherList.status,200);
      assert.equal(otherList.data.lessons.find((item:any)=>item.id===packageLesson.id).completed,false);
      const leaked=await client.query('SELECT COUNT(*)::int AS n FROM student_curriculum_lesson_progress WHERE student_id=$1',[studentB]);
      assert.equal(leaked.rows[0].n,0,'no progress row is stored for the other learner');

      const unauthorizedDetail=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id),'GET',tokens.c);
      assert.equal(unauthorizedDetail.status,404,'a JSS3 learner cannot retrieve an SS1 Biology lesson');
      const unauthorizedGenerate=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id)+'/generate','POST',tokens.c);
      assert.equal(unauthorizedGenerate.status,404,'a JSS3 learner cannot generate an SS1 Biology lesson');
      const unauthorizedPractice=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id)+'/practice','POST',tokens.c,{answers:selected});
      assert.equal(unauthorizedPractice.status,404,'a JSS3 learner cannot submit practice for an SS1 Biology lesson');
      const unauthorizedProgress=await request('/learning/ss1/lessons/'+encodeURIComponent(packageLesson.id)+'/progress','POST',tokens.c);
      assert.equal(unauthorizedProgress.status,404,'a JSS3 learner cannot mark an SS1 Biology lesson complete');

      const cache=await client.query('SELECT lesson_json,context_sha256 FROM curriculum_generated_lessons WHERE cache_key LIKE $1',['ss1:%:'+packageLesson.id]);
      assert.equal(cache.rows.length,1,'generated lesson is persisted for subsequent delivery');
      assert.equal(cache.rows[0].lesson_json.title,generated.data.lesson.title);
      assert.equal(providerRequests.length,1,'the cached request does not call the provider again');

      console.log('SS1_BIOLOGY_JOURNEY_EVIDENCE '+JSON.stringify({
        package_commit:approval.package_commit,package_blob:gitBlobSha,approver:approval.approver,
        authenticated_roster_access:'PASS',topic_access:'PASS',lesson_generation:'PASS',
        provider:'shared-agent-service (local deterministic integration-test adapter)',
        provider_requests:providerRequests.length,practice_questions:questions.length,
        practice_marking:'PASS (server-side marking; 1/5 deliberately selected correct in marking fixture)',
        explanations:'PASS (released only after server marking)',practice_history:'PASS',weak_area_persistence:'PASS',progress_persistence:'PASS',progress_retrieval:'PASS',
        cross_student_progress_isolation:'PASS',unauthorized_class_content:'PASS',
      }));
    }finally{
      console.log=originalLog;
      if(appServer){appServer.closeAllConnections?.();await new Promise(resolve=>appServer.close(resolve));}
      if(providerServer){providerServer.closeAllConnections?.();await new Promise(resolve=>providerServer.close(resolve));}
      if(pool) await pool.end();
      await client.query('RESET search_path');
      await client.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
      if(ownsRateLimit) await client.query('DROP TABLE IF EXISTS public.rate_limit_counters');
      if(ownsSettings) await client.query('DROP TABLE IF EXISTS public.learning_access_settings');
      await client.end();
    }
  });
