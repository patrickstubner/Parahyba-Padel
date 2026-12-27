-- Expand-only group color for colored group badges.
-- Stores a palette id (never raw CSS). NULL on older rows; clients fall back deterministically by group position.
-- N-1 continues to ignore the new column.

ALTER TABLE groups ADD COLUMN color TEXT;
