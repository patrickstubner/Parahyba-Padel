-- Expand-only Americano schedule overrides (Issue #154, phase 2).
-- Stores a JSON array of AmericanoScheduleOverride objects when the organizer moves games.
-- NULL when no games have been moved; N-1 continues to ignore the new column.

ALTER TABLE tournaments ADD COLUMN schedule_overrides TEXT;
