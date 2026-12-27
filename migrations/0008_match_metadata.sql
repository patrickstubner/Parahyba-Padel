-- Expand-only match metadata for live tournament snapshots (voided matches and knockout stage labels).
-- N-1 continues to ignore the new columns.

ALTER TABLE matches ADD COLUMN voided INTEGER NOT NULL DEFAULT 0 CHECK (voided IN (0, 1));
ALTER TABLE matches ADD COLUMN stage TEXT;
ALTER TABLE matches ADD COLUMN placement_rank INTEGER CHECK (placement_rank IS NULL OR placement_rank >= 1);
