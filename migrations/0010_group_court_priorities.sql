-- Expand-only group court priorities for grouped tournaments (including Super Mexicano court bonus ranking).
-- Stores a JSON array of distinct positive integer court numbers (e.g. "[3,1]"). NULL on older rows.
-- N-1 continues to ignore the new column.

ALTER TABLE groups ADD COLUMN court_priorities TEXT;
