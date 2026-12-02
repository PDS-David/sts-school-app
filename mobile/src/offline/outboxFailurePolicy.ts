/**
 * Permanent client errors can never succeed by replaying the same request
 * unchanged (invalid payload, no permission, conflict, missing resource), so
 * the replay must stop retrying them. They are NOT discarded: they are moved to
 * the failed-writes list so the teacher is told and can correct, retry or
 * explicitly discard them. 401 is excluded (re-authentication fixes it), as are
 * 408/429 (transient).
 */
export function shouldQuarantineOutboxFailure(status: number | undefined): boolean {
  return status !== undefined
    && status >= 400
    && status < 500
    && status !== 401
    && status !== 408
    && status !== 429;
}
