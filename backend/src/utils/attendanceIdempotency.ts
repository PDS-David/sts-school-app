import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
export type AttendanceIdempotencyClaim = { kind: 'claimed' } | { kind: 'replay'; response: Record<string, unknown> } | { kind: 'mismatch' };
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(record[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}
export function attendanceRequestHash(route: 'single' | 'bulk', schoolCode: string | null, payload: unknown): string {
  return createHash('sha256').update(canonicalJson({ route, school_code: schoolCode, payload })).digest('hex');
}
export async function claimAttendanceIdempotency(client: PoolClient, actorId: string, key: string, requestHash: string): Promise<AttendanceIdempotencyClaim> {
  const inserted = await client.query("INSERT INTO attendance_idempotency_keys(actor_id,idempotency_key,request_hash) VALUES($1,$2,$3) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id",[actorId,key,requestHash]);
  if (inserted.rows.length) return { kind: 'claimed' };
  const existing = await client.query("SELECT request_hash,response_body FROM attendance_idempotency_keys WHERE actor_id=$1 AND idempotency_key=$2 FOR UPDATE",[actorId,key]);
  const row = existing.rows[0];
  if (!row) throw new Error('Attendance idempotency record disappeared during claim.');
  if (row.request_hash !== requestHash) return { kind: 'mismatch' };
  if (!row.response_body) throw new Error('Attendance idempotency record has no committed response.');
  return { kind: 'replay', response: row.response_body as Record<string, unknown> };
}
export async function completeAttendanceIdempotency(client: PoolClient, actorId: string, key: string, requestHash: string, response: Record<string, unknown>): Promise<void> {
  const updated = await client.query("UPDATE attendance_idempotency_keys SET response_body=$4::jsonb WHERE actor_id=$1 AND idempotency_key=$2 AND request_hash=$3 RETURNING actor_id",[actorId,key,requestHash,JSON.stringify(response)]);
  if (!updated.rows.length) throw new Error('Could not persist the attendance idempotency response.');
}
