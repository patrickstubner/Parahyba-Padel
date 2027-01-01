-- Expand-only live completion order for matches (multi-group rest rule).
-- NULL means the match is not settled or was settled before this column existed.
-- N-1 continues to ignore the new column.

ALTER TABLE matches ADD COLUMN finish_seq INTEGER CHECK (finish_seq IS NULL OR finish_seq >= 1);

-- Durable log of organizer overrides of the multi-group rest rule (JSON array:
-- who, when, round or substitution, group, matches, person). NULL means no overrides.
-- N-1 continues to ignore the new column.

ALTER TABLE tournaments ADD COLUMN multi_group_overrides TEXT;
