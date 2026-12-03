# Durable attendance conflict-resolution tombstone

## Status

Implemented in the consolidated attendance integration candidate.

## Record and scope

The resolution tombstone is stored as versioned metadata on the existing `attendance_conflict` record, using the same single AsyncStorage key. It is scoped by account, school code, class and term and contains the conflict record ID, `server_accepted_cleanup_pending` status, exact failed-write IDs, exact idempotency keys (including the newly accepted save key), resolution timestamp and schema version.

Using the existing conflict key avoids pretending AsyncStorage can atomically update multiple independent keys.

## Required order

1. After the server confirms a save, persist the tombstone before deleting any failed-write or conflict record.
2. If tombstone persistence fails, do not begin destructive cleanup. Keep the current screen locked and tell the teacher not to submit again.
3. Remove only the named failed-write records.
4. Remove the scoped conflict record last. If any cleanup step fails, the tombstone remains.
5. On screen hydration, load the tombstone before rebuilding conflicts from failed writes. Retry the same idempotent cleanup and do not show the old rejected values as a fresh conflict.
6. Background outbox replay and manual failed-write retry consult the tombstone. They suppress only the exact account-scoped failed-write IDs or idempotency keys it names. A new save with a different key is not suppressed.
7. Invalid JSON, mismatched scope, or an unknown tombstone version fails closed: screen recovery reports an error and replay/retry does not send the write.

## Restart and replay behavior

A crash after the tombstone is persisted leaves enough durable information to resume cleanup. A crash after some failed-write removals is safe because removals are idempotent and the tombstone remains until the scoped conflict record is removed. An outbox item whose idempotency key is covered by the tombstone is removed locally without another network send.

If the server accepted a request but the device cannot persist the tombstone at all, the app does not delete any recovery record and blocks another submission in the current screen. The backend's version check still rejects stale writes, but that storage-failure case cannot be made restart-transparent without a successful durable write; the UI explicitly reports this limitation rather than claiming cleanup completed.

## Older-client / downgrade contract

The backend requires both a valid `Idempotency-Key` and a non-negative `expected_version` for attendance writes. An older client that does not send these fields receives HTTP 400 and cannot bypass version checks. Replaying the exact same accepted key and payload returns the stored idempotent response; reusing a key with a different payload returns the distinct `IDEMPOTENCY_KEY_REUSE` 409 response.

**Rollout constraint:** distribute/require the version-aware mobile client before enabling the backend migration in production. This integration does not deploy the backend or run production migrations.

## Verification added

- tombstone persistence and recreation;
- exact account/failed-write/idempotency-key suppression;
- no suppression of a later save with a different key;
- partial cleanup failure and retry;
- unknown/corrupt tombstone fail-closed behavior;
- outbox replay skips a tombstoned accepted request without a network send;
- process-restart replay retains the original idempotency key and produces one logical write.
