-- Expand-only email + password accounts for the neutral login.
-- N-1 continues to ignore the new table.

CREATE TABLE user_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('organizer', 'admin')),
  password_hash TEXT NOT NULL,
  session_version INTEGER NOT NULL DEFAULT 0 CHECK (session_version >= 0),
  created_at TEXT NOT NULL,
  disabled_at TEXT
);

CREATE INDEX idx_user_accounts_email ON user_accounts (email);
