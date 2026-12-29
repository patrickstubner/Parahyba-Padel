-- Club and tournament sponsors (Issue #121). Expand-only: adds sponsors and per-tournament visibility tables.
-- Logo images live on Cloudinary (WebP only); D1 stores delivery metadata, display order, and visibility overrides.

CREATE TABLE IF NOT EXISTS sponsors (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('club', 'tournament')),
  tournament_id TEXT REFERENCES tournaments (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tagline TEXT,
  link_url TEXT,
  cloudinary_id TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  bytes INTEGER CHECK (bytes IS NULL OR bytes > 0),
  mime_type TEXT NOT NULL DEFAULT 'image/webp' CHECK (mime_type = 'image/webp'),
  sort_order INTEGER NOT NULL DEFAULT 0,
  default_visible INTEGER NOT NULL DEFAULT 1 CHECK (default_visible IN (0, 1)),
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0, 1)),
  created_at TEXT NOT NULL,
  CHECK (
    (scope = 'club' AND tournament_id IS NULL) OR
    (scope = 'tournament' AND tournament_id IS NOT NULL)
  ),
  CHECK (link_url IS NULL OR link_url LIKE 'https://%')
);

CREATE TABLE IF NOT EXISTS tournament_sponsor_visibility (
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  sponsor_id TEXT NOT NULL REFERENCES sponsors (id) ON DELETE CASCADE,
  visible INTEGER NOT NULL CHECK (visible IN (0, 1)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (tournament_id, sponsor_id)
);

CREATE INDEX IF NOT EXISTS idx_sponsors_scope_order ON sponsors (scope, sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_sponsors_tournament_order ON sponsors (tournament_id, sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_sponsors_is_test ON sponsors (is_test);
