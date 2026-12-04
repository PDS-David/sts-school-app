import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import academicRouter from '../backend/src/routes/academic.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { approveClassTeacher, removeFixtureClasses } from './helpers/approvedTeacherAssignments.mjs';

after(async () => { await pool.end(); });

async function makeUser(role: 'teacher' | 'admin', schoolCode: string | null, assignedClass: string | null, classNames: string[] = []) {
  const username = `term-settings-${role}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,assigned_class,assigned_class_names,is_active,pending_admin_review)
     VALUES($1,'test-hash',$2,$3,$4,$5,$6::text[],TRUE,FALSE) RETURNING id`,
    [username, role, `Term Settings ${role}`, schoolCode, assignedClass, classNames],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id, username, role, school_code: schoolCode, assigned_class: assignedClass,
      assigned_class_names: classNames, assigned_subject_ids: [],
    }),
  };
}

// T-003A-04: academic-term settings are ADMIN-ONLY. The central teacher-authorization policy has no
// term-settings operation, so no kind of teacher may change any term field (including next_term_begins),
// while reading the term list needs at least one APPROVED teacher_assignments row.
test('term settings are admin-only: no teacher, however assigned, can change them; administrators can', async () => {
  const suffix = randomUUID();
  const year = `TERM-TEACHER/${suffix}`;
  const { rows: primaryTerms } = await query(
    `INSERT INTO terms(name,academic_year,school_code,days_opened,next_term_begins)
     VALUES('1st Term',$1,'primary',40,'Old date') RETURNING id`, [year]);
  const { rows: secondaryTerms } = await query(
    `INSERT INTO terms(name,academic_year,school_code,days_opened)
     VALUES('1st Term',$1,'secondary',40) RETURNING id`, [year]);
  const primaryTermId = Number(primaryTerms[0].id);
  const secondaryTermId = Number(secondaryTerms[0].id);
  const { rows: subj } = await query(
    `INSERT INTO subjects(school_code,name,code) VALUES('primary',$1,$2) RETURNING id`,
    [`TS Subject ${suffix.slice(0, 8)}`, `TS-${suffix.slice(0, 8)}`]);
  const subjectId = Number(subj[0].id);

  const classTeacher = await makeUser('teacher','primary','Primary 4',['Primary 5']);   // approved class teacher (P4, P5)
  await approveClassTeacher(classTeacher.id, 'primary', ['Primary 4', 'Primary 5']);
  const subjectTeacher = await makeUser('teacher','primary',null,['Primary 4']);        // approved subject teacher only
  await query(
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
     SELECT $1,'primary',c.id,'subject_teacher',$2,'approved','admin' FROM classes c WHERE c.school_code='primary' AND c.name='Primary 4'`,
    [subjectTeacher.id, subjectId]);
  const mixedTeacher = await makeUser('teacher','primary',null);                        // class teacher P5 + subject teacher P4
  await approveClassTeacher(mixedTeacher.id, 'primary', ['Primary 5']);
  await query(
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,subject_id,status,origin)
     SELECT $1,'primary',c.id,'subject_teacher',$2,'approved','admin' FROM classes c WHERE c.school_code='primary' AND c.name='Primary 4'`,
    [mixedTeacher.id, subjectId]);
  const legacyOnly = await makeUser('teacher','primary','Primary 4',['Primary 4','Primary 5']); // legacy fields only
  const pendingTeacher = await makeUser('teacher','primary','Primary 4');
  await query(
    `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
     SELECT $1,'primary',c.id,'class_teacher','pending','admin' FROM classes c WHERE c.school_code='primary' AND c.name='Primary 4'`,
    [pendingTeacher.id]);
  const admin = await makeUser('admin','primary',null);
  const teachers = { classTeacher, subjectTeacher, mixedTeacher, legacyOnly, pendingTeacher };
  let server: Server | undefined;

  try {
    const app = express();
    app.use(express.json());
    app.use('/academic', academicRouter);
    server = app.listen(0,'127.0.0.1');
    await new Promise<void>((resolve,reject)=>{ server!.once('listening',resolve); server!.once('error',reject); });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/academic/terms`;
    const put = (termId:number, token:string, body:Record<string,unknown>) => fetch(`${base}/${termId}`,{
      method:'PUT',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(body),
    });
    const get = (token:string) => fetch(base,{ headers:{ authorization:`Bearer ${token}` } });

    for (const [label, who] of Object.entries(teachers)) {
      for (const body of [
        { next_term_begins: 'Teacher edit' }, { days_opened: 55 }, { is_current: true }, { name: '2nd Term' },
        { days_opened: 55, next_term_begins: 'Mixed request' }, {},
      ]) {
        const res = await put(primaryTermId, who.token, body);
        assert.equal(res.status, 403, `${label} must be refused ${JSON.stringify(body)}`);
      }
      const cross = await put(secondaryTermId, who.token, { next_term_begins: 'Cross-school' });
      assert.equal(cross.status, 403, `${label} must be refused on another school's term`);
    }
    const { rows: unchanged } = await query('SELECT days_opened,next_term_begins,name,is_current FROM terms WHERE id=$1',[primaryTermId]);
    assert.equal(Number(unchanged[0].days_opened),40, 'refused teacher requests changed nothing');
    assert.equal(unchanged[0].next_term_begins,'Old date');
    assert.equal(unchanged[0].name,'1st Term');
    const { rows: secUnchanged } = await query('SELECT days_opened,next_term_begins FROM terms WHERE id=$1',[secondaryTermId]);
    assert.deepEqual({ d: Number(secUnchanged[0].days_opened), n: secUnchanged[0].next_term_begins }, { d: 40, n: null });

    const adminNext = await put(primaryTermId,admin.token,{next_term_begins:'Monday, 12 January'});
    assert.equal(adminNext.status,200,'administrators can change the next-term date');
    assert.equal(((await adminNext.json()) as {term:{next_term_begins:string}}).term.next_term_begins,'Monday, 12 January');
    const adminDays = await put(primaryTermId,admin.token,{days_opened:60});
    assert.equal(adminDays.status,200,'administrators can change days_opened');
    assert.equal(((await adminDays.json()) as {term:{days_opened:number}}).term.days_opened,60);
    const adminUpdate = await put(primaryTermId,admin.token,{is_current:true,name:'2nd Term'});
    assert.equal(adminUpdate.status,200,'administrators retain existing term-management capability');
    assert.equal((await put(secondaryTermId,admin.token,{days_opened:50})).status,404,'a school-bound admin cannot touch another school term');

    // Reading the term list needs at least one approved assignment (class OR subject); legacy fields and
    // pending assignments grant nothing.
    for (const label of ['classTeacher','subjectTeacher'] as const) {
      const res = await get(teachers[label].token);
      assert.equal(res.status,200,`${label} may read the term list`);
      const terms = ((await res.json()) as {terms:Array<{school_code:string}>}).terms;
      assert.ok(terms.length > 0 && terms.every(t => t.school_code === 'primary'), 'only their own school terms');
    }
    for (const label of ['mixedTeacher','legacyOnly','pendingTeacher'] as const) {
      assert.equal((await get(teachers[label].token)).status,403,`${label} has no single approved teacher role and may not read terms`);
    }
    assert.equal((await get(admin.token)).status,200);
  } finally {
    if(server){server.closeAllConnections();await new Promise<void>(resolve=>server!.close(()=>resolve()));}
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[...Object.values(teachers).map(t=>t.id),admin.id]]);
    await query('DELETE FROM subjects WHERE id=$1',[subjectId]);
    await query('DELETE FROM terms WHERE id=ANY($1::int[])',[[primaryTermId,secondaryTermId]]);
    await removeFixtureClasses();
  }
});
