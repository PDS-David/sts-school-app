import type { Request } from 'express';
import { withTransaction } from '../db/pool.js';
import { auditContextFromRequest, auditInTransaction } from './audit.js';
import { revokeUserSessions } from './authSessions.js';
import { approvePendingTeacherAssignments, assertTeacherReadyForApproval, synchronizeAdminTeacherAssignments, TeacherAssignmentValidationError } from './teacherAssignments.js';

/**
 * Shared approve / reject logic for self-registered accounts (DEF-006, DEF-009).
 * Used by the Operations-only /admin routes and by the narrower /registrations
 * routes that Finance Admin may also call. All school scoping and eligibility
 * rules live here so both entry points behave identically.
 */

/** Only these roles self-register publicly, so only these can be decided on via /registrations. */
export const REVIEWABLE_ROLES = ['student', 'parent', 'teacher'] as const;

export type DecisionResult = { status: number; body: Record<string, unknown> };

type Opts = {
  /** Restrict the school; null means every school the caller is allowed to see. */
  schoolCode: string | null;
  /** Restrict the target's role; null means any role (legacy Operations behaviour). */
  roles: readonly string[] | null;
};

export async function approveRegistration(req: Request, id: string, opts: Opts): Promise<DecisionResult> {
  try {
    const result = await withTransaction(async (client) => {
      // Lock the row first so the allocation checked below is the allocation approved.
      const { rows: targetRows } = await client.query(
        `SELECT role,school_code,assigned_class,assigned_class_names,pending_admin_review,is_active
           FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2)
            AND ($3::text[] IS NULL OR role = ANY($3::text[])) FOR UPDATE`,
        [id, opts.schoolCode, opts.roles ? [...opts.roles] : null],
      );
      const target = targetRows[0];
      if (!target) return null;
      // Only a genuinely pending, still-active registration can be approved.
      if (!target.pending_admin_review) return { conflict: 'This account is not awaiting approval.' };
      if (!target.is_active) return { conflict: 'This registration was rejected or the account is deactivated. Reactivate it before approving.' };
      // A teacher's self-selected registration requests are never permissions.
      // Those registrations must use the explicit allocate-and-approve transaction
      // in /registrations/:id/allocate; a generic approval button may not promote
      // requested rows into real assignments.
      if (target.role === 'teacher') {
        const { rows: requests } = await client.query(
          `SELECT 1 FROM teacher_assignments
            WHERE user_id=$1 AND origin='self_registration'
              AND status IN ('pending','approved','review_required') LIMIT 1`,
          [id],
        );
        if (requests.length) {
          return { conflict: 'Teacher registrations require an explicit administrator allocation. Use the allocate action.' };
        }
        await assertTeacherReadyForApproval(client, id, target.school_code, target.assigned_class, target.assigned_class_names);
        await synchronizeAdminTeacherAssignments(client, id, req.user!.id, 'registration_approval');
      }
      await client.query('UPDATE users SET pending_admin_review=FALSE WHERE id=$1', [id]);
      if (target.role === 'teacher') await approvePendingTeacherAssignments(client, id, req.user!.id);
      // Promote self-registration grants too; they are already exact, pending central identities.
      if (target.role === 'teacher') {
        await client.query(
          `UPDATE teacher_assignments SET status='approved', decided_by=$2, decided_at=clock_timestamp(), updated_at=clock_timestamp()
            WHERE user_id=$1 AND origin='self_registration' AND status='pending'`,
          [id, req.user!.id],
        );
      }
      await auditInTransaction(
        client, req.user!, 'approve_self_registered_user', 'user', id,
        'administrator approved self-registered account',
        auditContextFromRequest(req, { schoolCode: target.school_code, metadata: { target_user_id: id } }),
      );
      return { ok: true };
    });
    if (!result) return { status: 404, body: { error: 'User not found' } };
    if ('conflict' in result) return { status: 409, body: { error: result.conflict } };
    return { status: 200, body: { ok: true } };
  } catch (error) {
    if (error instanceof TeacherAssignmentValidationError) return { status: 400, body: { error: error.message } };
    throw error;
  }
}

/**
 * Reject a pending registration without deleting anything: the account is deactivated with the
 * administrator's reason, stays flagged pending (so reactivation alone never grants access), its
 * sessions are revoked, and the decision is audited.
 */
export async function rejectRegistration(req: Request, id: string, opts: Opts): Promise<DecisionResult> {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 3 || reason.length > 300) {
    return { status: 400, body: { error: 'A reason (3 to 300 characters) is required to reject a registration.' } };
  }
  const result = await withTransaction(async (client) => {
    const { rows: targetRows } = await client.query(
      `SELECT role,school_code,pending_admin_review,is_active
         FROM users WHERE id=$1 AND ($2::text IS NULL OR school_code=$2)
          AND ($3::text[] IS NULL OR role = ANY($3::text[])) FOR UPDATE`,
      [id, opts.schoolCode, opts.roles ? [...opts.roles] : null],
    );
    const target = targetRows[0];
    if (!target) return null;
    if (!target.pending_admin_review) return { conflict: 'Only a registration that is awaiting approval can be rejected.' };
    if (!target.is_active) return { conflict: 'This registration has already been rejected.' };
    await client.query('UPDATE users SET is_active=FALSE, revocation_reason=$2 WHERE id=$1', [id, reason]);
    await revokeUserSessions(id, 'registration_rejected', { client });
    await auditInTransaction(
      client, req.user!, 'reject_self_registered_user', 'user', id,
      'administrator rejected self-registered account',
      auditContextFromRequest(req, { schoolCode: target.school_code, metadata: { target_user_id: id, reason } }),
    );
    return { ok: true };
  });
  if (!result) return { status: 404, body: { error: 'User not found' } };
  if ('conflict' in result) return { status: 409, body: { error: result.conflict } };
  return { status: 200, body: { ok: true } };
}
