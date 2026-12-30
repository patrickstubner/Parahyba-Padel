-- Expand-only multi-day tournament schedule (Issue #115).
-- Stores a JSON array of TournamentDay objects (date, startTime, optional endTime) when a tournament spans 2+ days.
-- NULL on single-day and older rows; N-1 continues to ignore the new column.

ALTER TABLE tournaments ADD COLUMN schedule_days TEXT;
