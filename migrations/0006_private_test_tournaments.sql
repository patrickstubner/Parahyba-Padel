-- Expand-only private test tournaments.
-- N-1 continues to ignore the new columns and index.
-- A private test tournament (is_private_test = 1) is visible only to its creator
-- (created_by_email, normalized server-side from the signed-in session), to organizers
-- who redeemed an invite for that tournament, and to spectators holding private_view_key.

ALTER TABLE tournaments ADD COLUMN is_private_test INTEGER NOT NULL DEFAULT 0 CHECK (is_private_test IN (0, 1));
ALTER TABLE tournaments ADD COLUMN created_by_email TEXT;
ALTER TABLE tournaments ADD COLUMN private_view_key TEXT;

CREATE INDEX idx_tournaments_private_test_creator ON tournaments (is_private_test, created_by_email);
