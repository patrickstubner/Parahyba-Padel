-- Expand-only organizer auth columns and rate-limit table.
-- N-1 continues to ignore the new columns and table.

ALTER TABLE tournament_organizers ADD COLUMN redeemed_at TEXT;
ALTER TABLE tournament_organizers ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0 CHECK (session_version >= 0);
ALTER TABLE tournament_organizers ADD COLUMN invite_kind TEXT NOT NULL DEFAULT 'link' CHECK (invite_kind IN ('link', 'qr'));
ALTER TABLE tournament_organizers ADD COLUMN qr_token_hash TEXT;
ALTER TABLE tournament_organizers ADD COLUMN qr_expires_at TEXT;

CREATE UNIQUE INDEX idx_tournament_organizers_qr_token_hash
  ON tournament_organizers (qr_token_hash)
  WHERE qr_token_hash IS NOT NULL;

CREATE UNIQUE INDEX idx_tournament_organizers_single_owner
  ON tournament_organizers (tournament_id)
  WHERE role = 'owner';

CREATE TABLE auth_rate_limits (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL CHECK (count >= 0)
);
