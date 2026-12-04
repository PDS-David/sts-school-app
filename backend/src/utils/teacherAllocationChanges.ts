import type { PoolClient } from 'pg';

/**
 * Which allocation fields in an Edit User request really change the teacher's stored allocation?
 *
 * The mobile Edit User form always sends the whole allocation payload (primary class, additional
 * classes, subject ids, class/subject grants) on every save, even when the administrator only
 * touched a phone number or the active toggle. `PUT /admin/users/:id` used to read the mere
 * PRESENCE of those fields as "allocations were rewritten", which re-ran the assignment sync, the
 * legacy-grant downgrades and the delete/rebuild of the grant tables on every save.
 *
 * An allocation field that is present but identical to what is stored is a no-op, so it is
 * reported as unchanged here and the handler treats it as absent. A field that is malformed is
 * reported as changed so the handler's own validation still rejects it with the usual message.
 */
export interface SentAllocationFields {
  assignedClass: string | null | undefined; // already blank->null normalised; undefined = omitted
  classNames: unknown;
  subjectIds: unknown;
  classSubjectGrants: unknown;
}

export interface CurrentAllocationRow {
  assigned_class: string | null;
  assigned_class_names: string[] | null;
  school_code: string | null;
}

export interface AllocationChanged {
  assignedClass: boolean;
  classNames: boolean;
  subjectIds: boolean;
  classSubjectGrants: boolean;
}

function sameSet(a: Iterable<string | number>, b: Iterable<string | number>): boolean {
  const left = new Set(a);
  const right = new Set(b);
  if (left.size !== right.size) return false;
  for (const value of left) if (!right.has(value)) return false;
  return true;
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  if (value.some((v) => typeof v !== 'string' || !v.trim())) return null;
  return value.map((v: string) => v.trim());
}

function subjectIdArray(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  if (value.some((id) => !Number.isSafeInteger(id) || id <= 0)) return null;
  return value as number[];
}

function grantKeys(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const keys: string[] = [];
  for (const grant of value) {
    if (!grant || typeof grant.class_name !== 'string' || !grant.class_name.trim() ||
        !Number.isSafeInteger(grant.subject_id) || grant.subject_id <= 0) return null;
    keys.push(`${grant.class_name.trim()}:${grant.subject_id}`);
  }
  return keys;
}

export async function resolveAllocationChanges(
  client: Pick<PoolClient, 'query'>,
  userId: string,
  current: CurrentAllocationRow,
  sent: SentAllocationFields,
): Promise<AllocationChanged> {
  const assignedClass = sent.assignedClass !== undefined &&
    (sent.assignedClass ?? null) !== (current.assigned_class ?? null);

  // Moving or clearing the primary class (a class/subject teacher conversion) is an explicit,
  // wholesale rewrite: every field that was sent is then honoured exactly as before.
  if (assignedClass) {
    return {
      assignedClass: true,
      classNames: sent.classNames !== undefined,
      subjectIds: sent.subjectIds !== undefined,
      classSubjectGrants: sent.classSubjectGrants !== undefined,
    };
  }

  const anchor = current.assigned_class ?? null;
  const storedNames = (current.assigned_class_names ?? []).filter((n) => n !== anchor);

  let classNames = sent.classNames !== undefined;
  if (classNames) {
    const names = stringArray(sent.classNames);
    if (names) classNames = !sameSet(names.filter((n) => n !== anchor), storedNames);
  }

  let subjectIds = sent.subjectIds !== undefined;
  if (subjectIds) {
    const ids = subjectIdArray(sent.subjectIds);
    if (ids) {
      const { rows } = await client.query(
        'SELECT subject_id FROM teacher_subjects WHERE user_id=$1', [userId],
      );
      subjectIds = !sameSet(ids, rows.map((row: any) => Number(row.subject_id)));
    }
  }

  let classSubjectGrants = sent.classSubjectGrants !== undefined;
  if (classSubjectGrants) {
    const keys = grantKeys(sent.classSubjectGrants);
    if (keys) {
      const { rows } = await client.query(
        `SELECT c.name AS class_name, tcs.subject_id
           FROM teacher_class_subjects tcs JOIN classes c ON c.id=tcs.class_id
          WHERE tcs.user_id=$1 AND c.school_code=$2`,
        [userId, current.school_code],
      );
      const stored = rows.map((row: any) => `${row.class_name}:${Number(row.subject_id)}`);
      // A duplicate in the request is malformed; leave it flagged so validation rejects it.
      classSubjectGrants = keys.length !== new Set(keys).size || !sameSet(keys, stored);
    }
  }

  return { assignedClass: false, classNames, subjectIds, classSubjectGrants };
}
