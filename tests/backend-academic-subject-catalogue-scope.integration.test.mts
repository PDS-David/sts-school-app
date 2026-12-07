import 'express-async-errors';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import test, { after } from 'node:test';
import { pool, query } from '../backend/src/db/pool.js';
import academicRouter from '../backend/src/routes/academic.js';
import { signAccess } from '../backend/src/utils/jwt.js';
import { getExpectedCurriculumSubjects } from '../backend/src/services/reportCompleteness.js';

after(async () => {
  await pool.end();
});

async function createTeacher(label: string) {
  const username = `catalogue-${label}-${randomUUID()}`;
  const { rows } = await query(
    `INSERT INTO users(username,password_hash,role,full_name,school_code,is_active,pending_admin_review)
     VALUES($1,'test-hash','teacher',$2,'primary',TRUE,FALSE) RETURNING id`,
    [username, `Catalogue ${label}`],
  );
  const id = String(rows[0].id);
  return {
    id,
    token: signAccess({
      id, username, role: 'teacher', school_code: 'primary',
      assigned_class: null, assigned_class_names: [], assigned_subject_ids: [],
    }),
  };
}

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/academic', academicRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/academic` };
}

test('GET /academic/subjects: class teachers see every school subject, subject teachers only their approved subjects', async () => {
  const suffix = randomUUID();
  const classA = `Catalogue A ${suffix}`;
  const classB = `Catalogue B ${suffix}`;
  const unassignedClass = `Catalogue Unassigned ${suffix}`;
  const subjects = {
    mathematics: 0, english: 0, science: 0, foreign: 0,
  };
  const teachers = {
    single: await createTeacher('single'),
    multi: await createTeacher('multi'),
    mixed: await createTeacher('mixed'),
    subjectOnly: await createTeacher('subject-only'),
  };
  const teacherIds = Object.values(teachers).map(t => t.id);
  const createdClassNames = [classA, classB, unassignedClass];
  const sourceIds: string[] = [];
  let foreignSubjectId = 0;
  let server: Server | undefined;

  try {
    await query(
      'INSERT INTO classes(school_code,name) VALUES($1,$2),($1,$3),($1,$4)',
      ['primary', classA, classB, unassignedClass],
    );
    const { rows: classRows } = await query(
      'SELECT id,name FROM classes WHERE school_code=$1 AND name=ANY($2::text[])',
      ['primary', createdClassNames],
    );
    const classIds = Object.fromEntries(classRows.map((row: any) => [row.name, Number(row.id)])) as Record<string, number>;

    for (const [key, name] of [
      ['mathematics', `Catalogue Mathematics ${suffix}`],
      ['english', `Catalogue English ${suffix}`],
      ['science', `Catalogue Science ${suffix}`],
      ['foreign', `Catalogue Foreign ${suffix}`],
    ] as const) {
      const { rows } = await query(
        'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
        ['primary', name, `CAT-${key}-${suffix.slice(0, 8)}`],
      );
      subjects[key] = Number(rows[0].id);
    }

    const addPackage = async (schoolCode: string, className: string, subjectName: string) => {
      const sourceId = `catalogue-test-${randomUUID()}`;
      sourceIds.push(sourceId);
      await query(
        `INSERT INTO nerdc_curriculum_packages(
           school_code,class_name,subject_name,source_id,source_title,edition,source_url,
           source_sha256,topic_count,status
         ) VALUES($1,$2,$3,$4,$5,'test','https://example.invalid/catalogue-test',$6,1,'ACTIVE')`,
        [schoolCode, className, subjectName, sourceId, sourceId, randomUUID().replaceAll('-', '').padEnd(64, '0').slice(0, 64)],
      );
    };

    const { rows: subjectRows } = await query(
      'SELECT id,name FROM subjects WHERE school_code=$1 AND id=ANY($2::int[])',
      ['primary', Object.values(subjects)],
    );
    const subjectName = Object.fromEntries(subjectRows.map((row: any) => [Number(row.id), row.name])) as Record<number, string>;

    // The same Mathematics subject occurs in both curricula; English is also shared.
    await addPackage('primary', classA, subjectName[subjects.mathematics]);
    await addPackage('primary', classA, subjectName[subjects.english]);
    await addPackage('primary', classB, subjectName[subjects.mathematics]);
    await addPackage('primary', classB, subjectName[subjects.english]);
    await addPackage('primary', classB, subjectName[subjects.science]);

    // A same-named class and subject in another school must never enter this school's result.
    const { rows: foreignRows } = await query(
      'INSERT INTO subjects(school_code,name,code) VALUES($1,$2,$3) RETURNING id',
      ['secondary', `Catalogue Foreign ${suffix}`, `CAT-F-${suffix.slice(0, 8)}`],
    );
    foreignSubjectId = Number(foreignRows[0].id);
    await addPackage('secondary', classA, `Catalogue Foreign ${suffix}`);

    const grant = async (teacherId: string, className: string, role: 'class_teacher' | 'subject_teacher', subjectId?: number) => {
      await query(
        `INSERT INTO teacher_assignments(user_id,school_code,class_id,subject_id,role,status,origin)
         VALUES($1,'primary',$2,$3,$4,'approved','admin')`,
        [teacherId, classIds[className], subjectId ?? null, role],
      );
    };

    // One approved class.
    await grant(teachers.single.id, classA, 'class_teacher');
    // Multiple approved classes.
    await grant(teachers.multi.id, classA, 'class_teacher');
    await grant(teachers.multi.id, classB, 'class_teacher');
    // Mixed responsibilities: class teacher in A, subject teacher for Science in B.
    await grant(teachers.mixed.id, classA, 'class_teacher');
    await grant(teachers.mixed.id, classB, 'subject_teacher', subjects.science);
    // Subject-only: Mathematics in A, Science in B.
    await grant(teachers.subjectOnly.id, classA, 'subject_teacher', subjects.mathematics);
    await grant(teachers.subjectOnly.id, classB, 'subject_teacher', subjects.science);

    const started = await startServer();
    server = started.server;
    const getSubjects = async (token: string, path = '/subjects') => {
      const response = await fetch(`${started.baseUrl}${path}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      return { status: response.status, body: await response.json() as { subjects?: Array<{ id: number; name: string }> } };
    };
    const ids = (body: { subjects?: Array<{ id: number }> }) =>
      (body.subjects ?? []).map(row => Number(row.id)).sort((a, b) => a - b);

    // A class teacher sees every subject in the school, whether or not the class has
    // an ACTIVE curriculum package, and the selection flag reflects the class.
    const allSchoolIds = [subjects.mathematics, subjects.english, subjects.science, subjects.foreign].sort((a, b) => a - b);
    const single = await getSubjects(teachers.single.token, `/subjects?class_name=${encodeURIComponent(classA)}`);
    assert.equal(single.status, 200);
    for (const id of allSchoolIds) assert.ok(ids(single.body).includes(id), 'class teacher sees every school subject');
    const flagged = (single.body.subjects ?? []) as Array<{ id: number; selected_for_class?: boolean }>;
    assert.equal(flagged.find(r => r.id === subjects.mathematics)?.selected_for_class, true);
    assert.equal(flagged.find(r => r.id === subjects.science)?.selected_for_class, false);

    // A multi-class class teacher also sees the whole school list, each subject once.
    const multi = await getSubjects(teachers.multi.token);
    assert.equal(multi.status, 200);
    for (const id of allSchoolIds) assert.ok(ids(multi.body).includes(id));
    assert.equal(new Set(ids(multi.body)).size, ids(multi.body).length, 'each subject occurs only once');

    // A legacy mixed-role account has no subject catalogue access until converted to one role.
    const mixedA = await getSubjects(teachers.mixed.token, `/subjects?class_name=${encodeURIComponent(classA)}`);
    const mixedB = await getSubjects(teachers.mixed.token, `/subjects?class_name=${encodeURIComponent(classB)}`);
    assert.equal(mixedA.status, 403);
    assert.equal(mixedB.status, 403);
    const mixedUnion = await getSubjects(teachers.mixed.token);
    assert.equal(mixedUnion.status, 200);
    assert.deepEqual(ids(mixedUnion.body), []);

    // Subject-only grants are exact class/subject pairs, not a school-wide subject union.
    const subjectOnlyUnion = await getSubjects(teachers.subjectOnly.token);
    const subjectOnlyA = await getSubjects(teachers.subjectOnly.token, `/subjects?class_name=${encodeURIComponent(classA)}`);
    const subjectOnlyB = await getSubjects(teachers.subjectOnly.token, `/subjects?class_name=${encodeURIComponent(classB)}`);
    assert.equal(subjectOnlyUnion.status, 200);
    assert.equal(subjectOnlyA.status, 200);
    assert.equal(subjectOnlyB.status, 200);
    assert.deepEqual(ids(subjectOnlyUnion.body), [subjects.mathematics, subjects.science].sort((a, b) => a - b));
    assert.deepEqual(ids(subjectOnlyA.body), [subjects.mathematics]);
    assert.deepEqual(ids(subjectOnlyB.body), [subjects.science]);

    // An unassigned class is rejected even though it belongs to the same school.
    const unassigned = await getSubjects(
      teachers.single.token,
      `/subjects?class_name=${encodeURIComponent(unassignedClass)}`,
    );
    assert.equal(unassigned.status, 403);

    // Explicit cross-school selection is rejected; foreign curriculum rows never leak.
    const crossSchool = await getSubjects(teachers.single.token, '/subjects?school_code=secondary');
    assert.equal(crossSchool.status, 403);
    assert.ok(!ids(multi.body).includes(foreignSubjectId), 'another school\'s subjects never leak');
    // Class teachers can add a class-specific subject; it appears in the
    // score-entry catalogue. Removing it deactivates only that class mapping.
    const addedName = `Catalogue Added ${suffix}`;
    const addResponse = await fetch(`${started.baseUrl}/class-subjects`, {
      method: 'POST',
      headers: { authorization: `Bearer ${teachers.single.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ class_name: classA, name: addedName, code: 'ADD' }),
    });
    assert.equal(addResponse.status, 201);
    const added = await addResponse.json() as { subject: { id: number } };
    const afterAdd = await getSubjects(teachers.single.token, `/subjects?class_name=${encodeURIComponent(classA)}`);
    assert.ok(ids(afterAdd.body).includes(added.subject.id), 'new class subject is selectable for score entry');
    assert.ok((await getExpectedCurriculumSubjects('primary', classA)).some(subject => subject.id === added.subject.id), 'new class subject is included in term and session report expectations');

    const removed = await fetch(`${started.baseUrl}/class-subjects/${added.subject.id}?class_name=${encodeURIComponent(classA)}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${teachers.single.token}` },
    });
    assert.equal(removed.status, 200);
    const afterRemove = await getSubjects(teachers.single.token, `/subjects?class_name=${encodeURIComponent(classA)}`);
    const afterRemoveRow = ((afterRemove.body.subjects ?? []) as Array<{ id: number; selected_for_class?: boolean }>).find(r => r.id === added.subject.id);
    assert.equal(afterRemoveRow?.selected_for_class, false, 'deselected subject stays in the school list but is no longer selected for the class');
    assert.ok(!(await getExpectedCurriculumSubjects('primary', classA)).some(subject => subject.id === added.subject.id), 'deactivated subject is excluded from future report completeness');
    const retainedSubject = await query('SELECT id FROM subjects WHERE id=$1 AND school_code=$2', [added.subject.id, 'primary']);
    assert.equal(retainedSubject.rows.length, 1, 'subject catalogue row remains; historical score foreign keys are not deleted');
    const inactiveOverride = await query(
      `SELECT is_active FROM teacher_class_subject_overrides o
        JOIN classes c ON c.id=o.class_id
       WHERE c.school_code=$1 AND c.name=$2 AND o.subject_id=$3`,
      ['primary', classA, added.subject.id],
    );
    assert.equal(inactiveOverride.rows[0]?.is_active, false);

  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (sourceIds.length) {
      await query('DELETE FROM nerdc_curriculum_packages WHERE source_id=ANY($1::text[])', [sourceIds]).catch(() => undefined);
    }
    await query('DELETE FROM users WHERE id=ANY($1::uuid[])', [teacherIds]).catch(() => undefined);
    await query('DELETE FROM subjects WHERE school_code=$1 AND name LIKE $2', ['primary', `Catalogue % ${suffix}`]).catch(() => undefined);
    await query('DELETE FROM subjects WHERE school_code=$1 AND name=$2', ['secondary', `Catalogue Foreign ${suffix}`]).catch(() => undefined);
    await query('DELETE FROM classes WHERE school_code=$1 AND name=ANY($2::text[])', ['primary', createdClassNames]).catch(() => undefined);
  }
});
