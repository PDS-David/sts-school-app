import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require=createRequire(new URL('../backend/package.json',import.meta.url));
const pg=require('pg');
const connectionString=process.env.TEST_DATABASE_URL??process.env.DATABASE_URL;

test('class-practice API enforces ownership and serializes concurrent submissions without touching physical reports',
  {skip:!connectionString?'TEST_DATABASE_URL or DATABASE_URL is not configured.':false},
  async()=>{
    const client=new pg.Client({connectionString});
    await client.connect();
    const schema='class_practice_it_'+randomUUID().replace(/-/g,'');
    let server:any=null;
    let aiServer:any=null;
    let pool:any=null;
    let ownsPublicSettingsFixture=false;
    let ownsPublicRateLimitFixture=false;
    const previousAiAgentServiceUrl=process.env.AI_AGENT_SERVICE_URL;
    try{
      await client.query('CREATE SCHEMA '+schema);
      await client.query('SET search_path TO '+schema);
      await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
      const {rows:settingsFixture}=await client.query("SELECT to_regclass('public.learning_access_settings') AS existing");
      if(!settingsFixture[0].existing){
        await client.query('CREATE TABLE public.learning_access_settings(id INTEGER PRIMARY KEY,free_launch_mode BOOLEAN,term_pin_enforced BOOLEAN,curriculum_sequence_enforced BOOLEAN)');
        await client.query('INSERT INTO public.learning_access_settings VALUES(1,true,false,false)');
        ownsPublicSettingsFixture=true;
      }
      const {rows:rateLimitFixture}=await client.query("SELECT to_regclass('public.rate_limit_counters') AS existing");
      if(!rateLimitFixture[0].existing){
        const rateLimitMigration=await readFile(new URL('../backend/migrations/0003_rate_limit_counters.sql',import.meta.url),'utf8');
        await client.query(rateLimitMigration);
        ownsPublicRateLimitFixture=true;
      }
      await client.query(`CREATE TABLE users(
        id UUID PRIMARY KEY,username TEXT,role TEXT,school_code TEXT,assigned_class TEXT,
        assigned_class_names TEXT[] DEFAULT '{}',can_manage_all_schools BOOLEAN DEFAULT false,
        is_active BOOLEAN DEFAULT true,access_expires_at TIMESTAMPTZ,revocation_reason TEXT,
        pending_admin_review BOOLEAN DEFAULT false,must_set_pin BOOLEAN DEFAULT false,must_change_pw BOOLEAN DEFAULT false)`);
      await client.query('CREATE TABLE auth_sessions(id UUID PRIMARY KEY,user_id UUID NOT NULL,revoked_at TIMESTAMPTZ,expires_at TIMESTAMPTZ)');
      await client.query('CREATE TABLE students(id UUID PRIMARY KEY,user_id UUID,school_code TEXT,class_name TEXT,deleted_at TIMESTAMPTZ)');
      await client.query('CREATE TABLE teacher_subjects(user_id UUID,subject_id INTEGER)');
      await client.query('CREATE TABLE classes(id SERIAL PRIMARY KEY,school_code TEXT,name TEXT)');
      await client.query('CREATE TABLE teacher_class_subjects(user_id UUID,class_id INTEGER,subject_id INTEGER)');
      await client.query('CREATE TABLE topics(id INTEGER PRIMARY KEY,title TEXT,subject_id INTEGER,school_code TEXT,class_name TEXT,term_id INTEGER,term_label TEXT,summary TEXT,description TEXT,source_reference TEXT,learning_objectives JSONB)');
      await client.query('CREATE TABLE subjects(id INTEGER PRIMARY KEY,name TEXT,school_code TEXT)');
      await client.query('CREATE TABLE terms(id INTEGER PRIMARY KEY,name TEXT,school_code TEXT,academic_year TEXT)');
      await client.query('CREATE TABLE topic_completions(student_id UUID,topic_id INTEGER,completed_at TIMESTAMPTZ DEFAULT now())');
      await client.query(`CREATE TABLE curriculum_generated_lessons(
        cache_key TEXT PRIMARY KEY,topic_id INTEGER,class_name TEXT,subject_name TEXT,term_label TEXT,topic_title TEXT,lesson_json JSONB,generated_at TIMESTAMPTZ DEFAULT now())`);
      await client.query('CREATE TABLE scores(id BIGINT PRIMARY KEY,score NUMERIC)');
      await client.query('CREATE TABLE attendance(id BIGINT PRIMARY KEY,present BOOLEAN)');
      await client.query('CREATE TABLE report_remarks(id BIGINT PRIMARY KEY,remark TEXT)');
      await client.query('INSERT INTO scores VALUES(1,72)');
      await client.query('INSERT INTO attendance VALUES(1,true)');
      await client.query("INSERT INTO report_remarks VALUES(1,'unchanged')");
      const migration=await readFile(new URL('../backend/migrations/0013_ai_class_practice.sql',import.meta.url),'utf8');
      await client.query(migration);

      const school='secondary',studentUser=randomUUID(),otherUser=randomUUID(),mismatchUser=randomUUID(),student=randomUUID(),otherStudent=randomUUID(),mismatchStudent=randomUUID(),topic=501;
      await client.query("INSERT INTO users(id,username,role,school_code,is_active) VALUES($1,'student-one','student',$4,true),($2,'student-two','student',$4,true),($3,'student-mismatch','student',$4,true)",[studentUser,otherUser,mismatchUser,school]);
      await client.query("INSERT INTO students(id,user_id,school_code,class_name) VALUES($1,$2,$3,'SS 1'),($4,$5,$3,'SS 1'),($6,$7,'primary','SS 1')",[student,studentUser,school,otherStudent,otherUser,mismatchStudent,mismatchUser]);
      await client.query("INSERT INTO subjects(id,name,school_code) VALUES(1,'Mathematics',$1),(2,'Basic Science',$1)",[school]);
      await client.query(`INSERT INTO topics(id,title,subject_id,school_code,class_name,term_label,source_reference,learning_objectives)
        VALUES
          ($1,'Linear and spatial reasoning',1,$2,'SS 1','First Term','Approved source text with no legacy summary or description.', '["Identify the pattern","Explain the relationship"]'::jsonb),
          ($3,'Quadratic equations',1,$2,'SS 1','First Term','Approved source for an uncompleted topic.', '["Solve simple quadratic equations"]'::jsonb),
          ($4,'Vectors and matrices',1,$2,'SS 2','First Term','Approved source for a different class.', '["Describe vectors"]'::jsonb)`,[topic,school,topic+1,topic+2]);
      await client.query('INSERT INTO topic_completions(student_id,topic_id) VALUES($1,$2),($1,$3)',[student,topic,topic+2]);

      const questions=(order:string[])=>order.map((concept,index)=>({id:'q'+index,concept,question:'Test '+concept,options:[{key:'A',text:'Yes'},{key:'B',text:'No'},{key:'C',text:'Maybe'},{key:'D',text:'None'}],correct_answer:'A',explanation:'Because the lesson establishes this result.',marks:1}));
      const insertSet=async(order:string[])=>{
        const {rows}=await client.query(`INSERT INTO class_practice_sets(student_id,topic_id,class_name,subject_name,term_label,topic_title,questions)
          VALUES($1,$2,'SS 1','Mathematics','First Term','Completed lesson',$3::jsonb) RETURNING id`,
          [student,topic,JSON.stringify(questions(order))]);
        return rows[0].id;
      };
      const first=await insertSet(['Algebra','Geometry']);
      const second=await insertSet(['Geometry','Algebra']);
      const duplicate=await insertSet(['Algebra','Geometry']);

      const dbUrl=new URL(connectionString);
      dbUrl.searchParams.set('options','-c search_path='+schema);
      process.env.DATABASE_URL=dbUrl.toString();
      process.env.JWT_SECRET='class-practice-integration-test-secret';
      process.env.JWT_REFRESH_SECRET='class-practice-integration-refresh-secret';
      process.env.FREE_LAUNCH_MODE='true';
      process.env.NODE_ENV='test';
      const express=require('express');
      const http=require('node:http');
      let aiMode:'valid'|'malformed'|'unavailable'='valid';
      let receivedPrompt='';
      const generatedQuestions={
        questions:[
          {concept:'Linear and spatial reasoning',difficulty:'standard',question:'Which statement identifies the repeating pattern in the sequence?',options:[{key:'A',text:'The same rule repeats'},{key:'B',text:'Every item is unrelated'},{key:'C',text:'The sequence stops'},{key:'D',text:'The order is random'}],correct_answer:'A',explanation:'The same rule is applied repeatedly to produce the sequence.',marks:1},
          {concept:'Identify the pattern',difficulty:'standard',question:'What should you inspect first when identifying a repeating pattern?',options:[{key:'A',text:'The repeated elements'},{key:'B',text:'The page colour'},{key:'C',text:'The font size'},{key:'D',text:'The paper width'}],correct_answer:'A',explanation:'Inspecting repeated elements helps reveal the rule that governs the pattern.',marks:1},
          {concept:'Explain the relationship',difficulty:'standard',question:'Why is explaining a relationship useful in reasoning?',options:[{key:'A',text:'It describes how ideas connect'},{key:'B',text:'It removes all evidence'},{key:'C',text:'It changes the topic'},{key:'D',text:'It avoids a conclusion'}],correct_answer:'A',explanation:'An explanation states how the observed ideas or elements are connected.',marks:1},
        ],
      };
      aiServer=http.createServer((req:any,res:any)=>{
        let body='';
        req.on('data',(chunk:any)=>body+=chunk);
        req.on('end',()=>{
          const payload=JSON.parse(body);
          receivedPrompt=String(payload.prompt??'');
          res.setHeader('Content-Type','application/json');
          res.statusCode=aiMode==='unavailable'?503:200;
          const text=aiMode==='valid'?JSON.stringify(generatedQuestions):aiMode==='malformed'?'{malformed json':'AI service temporarily unavailable';
          res.end(JSON.stringify({text}));
        });
      });
      aiServer.listen(0);
      await new Promise(resolve=>aiServer.once('listening',resolve));
      process.env.AI_AGENT_SERVICE_URL='http://127.0.0.1:'+aiServer.address().port;
      const [{default:router},{signAccess},{pool:databasePool}]=await Promise.all([
        import('../backend/src/routes/classPractice.ts'),
        import('../backend/src/utils/jwt.ts'),
        import('../backend/src/db/pool.ts')
      ]);
      pool=databasePool;
      const app=express();app.use(express.json());app.use('/class-practice',router);
      server=app.listen(0);
      await new Promise(resolve=>server.once('listening',resolve));
      const base='http://127.0.0.1:'+server.address().port;
      const token=(id:string,username:string)=>signAccess({id,username,role:'student',school_code:school,assigned_class:'SS 1',assigned_class_names:[],can_manage_all_schools:false});
      const one=token(studentUser,'student-one'),two=token(otherUser,'student-two'),mismatch=token(mismatchUser,'student-mismatch');
      const practiceBody=(topicId=topic,overrides:Record<string,unknown>={})=>({
        topic_id:topicId,class_name:'SS 1',subject_id:1,subject_name:'Mathematics',
        topic_title:topicId===topic+1?'Quadratic equations':topicId===topic+2?'Vectors and matrices':'Linear and spatial reasoning',
        ...overrides,
      });
      // The API requires the selection context and compares it with the authenticated roster and database topic.
      // They must use the validated lesson cache; raw source text is never used as a fallback.
      const missingContext=await fetch(base+'/class-practice/sets', {
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify({topic_id:topic}),signal:AbortSignal.timeout(15000)
      });
      assert.equal(missingContext.status,400);
      assert.equal((await missingContext.json()).code,'PRACTICE_CONTEXT_REQUIRED');

      const invalidTopic=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody(0)),signal:AbortSignal.timeout(15000),
      });
      assert.equal(invalidTopic.status,400);

      const mismatchedClass=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody(topic,{class_name:'SS 2'})),signal:AbortSignal.timeout(15000),
      });
      assert.equal(mismatchedClass.status,409);
      assert.equal((await mismatchedClass.json()).code,'PRACTICE_CONTEXT_MISMATCH');

      const mismatchedSubject=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody(topic,{subject_id:2,subject_name:'Basic Science'})),signal:AbortSignal.timeout(15000),
      });
      assert.equal(mismatchedSubject.status,409);
      assert.equal((await mismatchedSubject.json()).code,'PRACTICE_CONTEXT_MISMATCH');

      const mismatchedTopic=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody(topic,{topic_title:'Decimals'})),signal:AbortSignal.timeout(15000),
      });
      assert.equal(mismatchedTopic.status,409);
      assert.equal((await mismatchedTopic.json()).code,'PRACTICE_CONTEXT_MISMATCH');

      const unauthorizedTopic=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody(topic+1)),signal:AbortSignal.timeout(15000),
      });
      assert.equal(unauthorizedTopic.status,403);
      assert.equal((await unauthorizedTopic.json()).code,'TOPIC_NOT_AVAILABLE_FOR_PRACTICE');

      const otherClassTopic=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody(topic+2,{class_name:'SS 2'})),signal:AbortSignal.timeout(15000),
      });
      assert.equal(otherClassTopic.status,403,'a completed topic from another class is still outside the authenticated student scope');
      assert.equal((await otherClassTopic.json()).code,'TOPIC_NOT_AVAILABLE_FOR_PRACTICE');

      // Imported curriculum topics have source_reference but no legacy summary/description.
      const practiceContext=await fetch(base+'/class-practice/sets', {
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody()),signal:AbortSignal.timeout(15000),
      });
      assert.equal(practiceContext.status,409);
      assert.equal((await practiceContext.json()).code,'CURRICULUM_LESSON_REQUIRED');
      const uncompletedContext=await fetch(base+'/class-practice/sets', {
        method:'POST',headers:{Authorization:'Bearer '+two,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody()),signal:AbortSignal.timeout(15000)
      });
      assert.equal(uncompletedContext.status,403);



      const submit=async(setId:string,auth:string)=>{
        const response=await fetch(base+'/class-practice/sets/'+setId+'/submit',{
          method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},
          body:JSON.stringify({answers:[{question_id:'q0',answer:'A'},{question_id:'q1',answer:'B'}]}),
          signal:AbortSignal.timeout(15000)
        });
        return {status:response.status,data:await response.json()};
      };

      const concurrent=await Promise.all([submit(first,one),submit(second,one)]);
      assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,200]);
      const recovered=await fetch(base+'/class-practice/sets/'+first,{headers:{Authorization:'Bearer '+one},signal:AbortSignal.timeout(15000)});
      assert.equal(recovered.status,200);
      const recoveredBody=await recovered.json();
      assert.equal(recoveredBody.result.submitted,true);
      assert.equal(recoveredBody.result.results.length,2);
      assert.equal((await fetch(base+'/class-practice/sets/'+first,{headers:{Authorization:'Bearer '+two}})).status,404);
      const duplicates=await Promise.all([submit(duplicate,one),submit(duplicate,one)]);
      assert.deepEqual(duplicates.map(x=>x.status).sort(),[200,409]);
      assert.equal((await submit(first,two)).status,404);

      const {rows:attempts}=await client.query('SELECT COUNT(*)::int AS n FROM class_practice_attempts WHERE student_id=$1',[student]);
      assert.equal(attempts[0].n,6);
      const {rows:performance}=await client.query('SELECT concept,attempts,correct_attempts,accuracy FROM class_practice_concept_performance WHERE student_id=$1 ORDER BY concept',[student]);
      assert.deepEqual(performance.map((x:any)=>x.concept),['Algebra','Geometry']);
      assert.deepEqual(performance.map((x:any)=>[Number(x.attempts),Number(x.correct_attempts),Number(x.accuracy)]),[[3,2,2/3],[3,1,1/3]].map(x=>[x[0],x[1],Number(x[2].toFixed(4))]));
      const {rows:recommendations}=await client.query("SELECT COUNT(*)::int AS n FROM class_practice_remediation_recommendations WHERE student_id=$1 AND status='open'",[student]);
      assert.equal(recommendations[0].n,2);

      const {rows:physical}=await client.query('SELECT (SELECT score FROM scores WHERE id=1) AS score,(SELECT present FROM attendance WHERE id=1) AS present,(SELECT remark FROM report_remarks WHERE id=1) AS remark');
      assert.deepEqual(physical[0],{score:'72',present:true,remark:'unchanged'});
      const otherProgress=await fetch(base+'/class-practice/progress',{headers:{Authorization:'Bearer '+two},signal:AbortSignal.timeout(15000)});
      assert.equal(otherProgress.status,200);
      assert.deepEqual((await otherProgress.json()).concept_performance,[]);
      const mismatchedProgress=await fetch(base+'/class-practice/progress',{headers:{Authorization:'Bearer '+mismatch},signal:AbortSignal.timeout(15000)});
      assert.equal(mismatchedProgress.status,403,'practice history is denied when the authenticated school disagrees with the active student roster');
      const mismatchedSet=await fetch(base+'/class-practice/sets/'+first,{headers:{Authorization:'Bearer '+mismatch},signal:AbortSignal.timeout(15000)});
      assert.equal(mismatchedSet.status,403,'practice set retrieval is denied for a mismatched school identity');

      const {curriculumLessonCacheKey}=await import('../backend/src/services/curriculumLessonCache.ts');
      const cacheKey=curriculumLessonCacheKey(topic,school,'SS 1');
      const validatedLesson={
        title:'Linear and spatial reasoning',
        introduction:'This lesson introduces patterns and spatial relationships and explains how careful observation helps learners describe the rules connecting ideas and shapes.',
        sections:[
          {heading:'Identify the pattern',content:'A pattern is an arrangement that follows a rule. To identify it, observe the elements in order, compare what changes, and look for a repeated or predictable relationship.'},
          {heading:'Explain the relationship',content:'A relationship describes how two or more elements are connected. Explaining it means stating the rule clearly and supporting the statement with observations from the pattern.'},
        ],
        summary:'Patterns follow rules, and relationships explain how their elements are connected.',
        practice_questions:Array.from({length:5},(_,index)=>({
          stem:'Which statement best describes a pattern? Item '+(index+1),
          options:[{key:'A',text:'An arrangement following a rule'},{key:'B',text:'A random collection'},{key:'C',text:'An unrelated list'},{key:'D',text:'A single isolated mark'}],
          correct_keys:['A'],explanation:'A pattern follows a rule that can be observed and described.',
        })),
      };
      await client.query(
        `INSERT INTO curriculum_generated_lessons(cache_key,topic_id,class_name,subject_name,term_label,topic_title,lesson_json)
         VALUES($1,$2,'SS 1','Mathematics','First Term','Linear and spatial reasoning',$3::jsonb)`,
        [cacheKey,topic,JSON.stringify(validatedLesson)],
      );
      const generatedPractice=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody()),signal:AbortSignal.timeout(15000),
      });
      assert.equal(generatedPractice.status,201);
      const generatedPracticeBody=await generatedPractice.json();
      assert.equal(generatedPracticeBody.questions.length,3);
      assert.ok(generatedPracticeBody.questions.every((question:any)=>[
        'Linear and spatial reasoning','Identify the pattern','Explain the relationship',
      ].includes(question.concept)));
      assert.match(receivedPrompt,/Class: SS 1; Subject: Mathematics; Term: First Term; Lesson: Linear and spatial reasoning/);
      assert.match(receivedPrompt,/A pattern is an arrangement that follows a rule/);
      assert.equal('correct_answer' in generatedPracticeBody.questions[0],false);
      assert.equal('explanation' in generatedPracticeBody.questions[0],false);
      const generatedSetId=generatedPracticeBody.set.id;
      const generatedSubmit=await fetch(base+'/class-practice/sets/'+generatedSetId+'/submit',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify({answers:generatedPracticeBody.questions.map((q:any,index:number)=>({question_id:q.id,answer:index===1?'B':'A'}))}),
        signal:AbortSignal.timeout(15000),
      });
      assert.equal(generatedSubmit.status,200);
      const generatedResult=await generatedSubmit.json();
      assert.equal(generatedResult.score,2);
      assert.equal(generatedResult.total,3);
      assert.equal(generatedResult.results[0].correct,true);
      assert.equal(generatedResult.results[1].correct,false);
      assert.ok(generatedResult.results[1].explanation.length>10);
      const generatedRecovery=await fetch(base+'/class-practice/sets/'+generatedSetId,{headers:{Authorization:'Bearer '+one},signal:AbortSignal.timeout(15000)});
      assert.equal(generatedRecovery.status,200);
      assert.equal((await generatedRecovery.json()).result.submitted,true);
      aiMode='malformed';
      const malformedPractice=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody()),signal:AbortSignal.timeout(15000),
      });
      assert.equal(malformedPractice.status,502,'malformed AI JSON is rejected as a retryable generation failure');
      const generationFailure=await malformedPractice.json();
      assert.equal(generationFailure.code,'PRACTICE_GENERATION_FAILED');
      assert.match(generationFailure.error,/Your lesson progress is safe/);
      assert.doesNotMatch(generationFailure.error,/JSON|SyntaxError|provider|Gemini/i);
      aiMode='unavailable';
      const unavailablePractice=await fetch(base+'/class-practice/sets',{
        method:'POST',headers:{Authorization:'Bearer '+one,'Content-Type':'application/json'},
        body:JSON.stringify(practiceBody()),signal:AbortSignal.timeout(15000),
      });
      assert.equal(unavailablePractice.status,502,'an unavailable AI provider is returned as a retryable generation failure');
      const unavailableFailure=await unavailablePractice.json();
      assert.equal(unavailableFailure.code,'PRACTICE_GENERATION_FAILED');
      assert.match(unavailableFailure.error,/Please try again shortly/);
      assert.doesNotMatch(unavailableFailure.error,/temporarily unavailable|provider|Gemini/i);
    } finally {
      if(server) await new Promise<void>(resolve=>server.close(()=>resolve()));
      if(aiServer) await new Promise<void>(resolve=>aiServer.close(()=>resolve()));
      if(pool) await pool.end();
      await client.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
      if(ownsPublicSettingsFixture)await client.query('DROP TABLE IF EXISTS public.learning_access_settings');
      if(ownsPublicRateLimitFixture)await client.query('DROP TABLE IF EXISTS public.rate_limit_counters');
      await client.end();
      if(previousAiAgentServiceUrl===undefined)delete process.env.AI_AGENT_SERVICE_URL;
      else process.env.AI_AGENT_SERVICE_URL=previousAiAgentServiceUrl;
    }
  });
