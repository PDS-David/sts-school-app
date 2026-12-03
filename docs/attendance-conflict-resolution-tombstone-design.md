# Attendance conflict resolution tombstone — deferred design

## Decision

This compatibility patch does **not** add a resolved-conflict tombstone. The current recovery record, failed-write records, and outbox are stored as separate AsyncStorage keys. AsyncStorage does not provide a multi-key transaction, and replay can start independently of the attendance screen. Adding a marker only to screen hydration would therefore not prevent the outbox replay path from observing and resubmitting a stale failed write.

## Safe design required before implementation

1. Define a versioned tombstone scoped by account, school code, class, and term. It must identify the exact conflict record ID, exact failed-write IDs, and the original idempotency keys. It must not suppress later saves for the same class/term.
2. Persist the tombstone with status `resolving` **before** deleting any failed-write or conflict record. If persisting the tombstone fails, do not start destructive cleanup or update the UI.
3. Make both startup/outbox replay and attendance-screen hydration load tombstones first. Replay must skip only the exact failed-write IDs / idempotency keys named by a valid tombstone; screen hydration must not reconstruct those same rejected writes as a new conflict.
4. Delete the named failed-write records, then the scoped conflict record. Verify each targeted record is absent before removing the tombstone. If any step fails, retain the tombstone and retry the same idempotent cleanup on the next startup.
5. Add crash-boundary tests for interruption after tombstone write, after each failed-write deletion, after conflict deletion, and before tombstone deletion. Also test concurrent new saves, account/school switching, corrupt/unknown tombstone versions, and duplicate IDs.
6. Define downgrade behavior. Older app versions do not understand tombstones and may replay the original outbox items. A safe rollout therefore needs an explicit minimum-client/upgrade policy or a server-side resolution contract that older clients cannot bypass.

## Backward compatibility and migration

No migration is performed by this patch. Existing conflict records and failed-write records remain in their current formats and continue to be read by the current code. A future tombstone implementation should treat an absent tombstone as the legacy format, validate versioned tombstones strictly, and never infer that a conflict is resolved merely because a tombstone is malformed or unreadable.

## Remaining blocker

The repository currently lacks a shared tombstone-aware replay gate and a defined old-client downgrade contract. Implementing only a marker write in the screen would create a false claim of restart safety: background replay could still submit the old request, and an older app could ignore the marker. The tombstone should be implemented only together with the replay gate, screen hydration behavior, verified cleanup lifecycle, downgrade policy, and process-restart tests described above.
