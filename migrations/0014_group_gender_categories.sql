-- Expand-only migration: add optional gender category per group and optional gender per player.
ALTER TABLE groups ADD COLUMN gender_category TEXT;
ALTER TABLE players ADD COLUMN gender TEXT;
