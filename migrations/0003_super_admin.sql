-- Expand-only Super-Admin session revocation state.
-- N-1 continues to ignore the new table.

CREATE TABLE super_admin_sessions (
  id TEXT PRIMARY KEY,
  session_version INTEGER NOT NULL DEFAULT 0 CHECK (session_version >= 0),
  session_expires_at TEXT
);

INSERT INTO super_admin_sessions (id, session_version, session_expires_at)
VALUES ('default', 0, NULL);

ALTER TABLE tournaments ADD COLUMN created_by_organizer_id TEXT;

CREATE INDEX idx_tournaments_created_by_organizer_id ON tournaments (created_by_organizer_id);
