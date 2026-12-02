// T-003A-04 test fixture helper. Teacher authority comes ONLY from approved teacher_assignments, so
// fixtures that model a "class teacher" (users.assigned_class set) must also hold approved
// class_teacher rows. Legacy columns are still populated by the callers on purpose, to prove that
// they are not what grants access. Classes that do not exist yet are created and removed again by
// removeFixtureClasses().
import { query } from '../../backend/src/db/pool.js';

const createdClassIds: number[] = [];

export async function approveClassTeacher(
  userId: string,
  schoolCode: string,
  classNames: Array<string | null | undefined>,
): Promise<void> {
  for (const name of [...new Set(classNames.filter((n): n is string => !!n))]) {
    let { rows } = await query('SELECT id FROM classes WHERE school_code=$1 AND name=$2', [schoolCode, name]);
    if (!rows[0]) {
      ({ rows } = await query('INSERT INTO classes(school_code,name) VALUES($1,$2) RETURNING id', [schoolCode, name]));
      createdClassIds.push(Number(rows[0].id));
    }
    await query(
      `INSERT INTO teacher_assignments(user_id,school_code,class_id,role,status,origin)
       VALUES($1,$2,$3,'class_teacher','approved','admin')`,
      [userId, schoolCode, rows[0].id],
    );
  }
}

/** Call after the fixture users are deleted (assignments cascade with their user). */
export async function removeFixtureClasses(): Promise<void> {
  if (!createdClassIds.length) return;
  await query('DELETE FROM classes WHERE id=ANY($1::int[])', [createdClassIds.splice(0)]);
}
