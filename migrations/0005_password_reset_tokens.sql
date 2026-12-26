-- Expand-only one-time password setup and reset tokens for D1 user accounts.
-- N-1 continues to ignore the new table.
-- Only an HMAC-SHA-256 digest of each token is stored; the raw token exists only in the URL fragment
-- of the link handed to the account owner.

CREATE TABLE password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('setup', 'reset')),
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL,
  created_by_email TEXT
);

CREATE INDEX idx_password_reset_tokens_user_consumed ON password_reset_tokens (user_id, consumed_at);
CREATE INDEX idx_password_reset_tokens_expires_at ON password_reset_tokens (expires_at);
