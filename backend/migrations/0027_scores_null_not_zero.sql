-- 0027: an unentered score component is NULL, never 0 (T-007).
--
-- Before this migration scores.ca1, scores.ca2 and scores.exam defaulted to 0, and the
-- mobile score screen sent 0 for a blank box, so "not entered yet" and "scored zero" were
-- stored identically. A blank mark then produced a real-looking total, a grade of F, a
-- last position, and a drag on class averages.
--
-- After this migration a component that was never entered stays NULL. The existing
-- generated column `total` (ca1 + ca2 + exam) already evaluates to NULL while any
-- component is NULL, so a total (and therefore a grade, position and average) exists only
-- once all three components are recorded. A zero must now be entered deliberately.
--
-- Structure only. This migration deliberately does NOT rewrite existing rows: a stored 0
-- cannot be told apart from a deliberately entered 0, so historical zeros are left exactly
-- as recorded. Any clean-up of legacy rows is a separate, explicitly reviewed step.
-- Idempotent: DROP DEFAULT is a no-op when the default is already gone.

ALTER TABLE scores ALTER COLUMN ca1  DROP DEFAULT;
ALTER TABLE scores ALTER COLUMN ca2  DROP DEFAULT;
ALTER TABLE scores ALTER COLUMN exam DROP DEFAULT;
