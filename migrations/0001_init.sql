-- Initial D1 schema for Parahyba Padel (expand-only).
-- Server rollbacks remain compatible because this migration only adds objects.

PRAGMA foreign_keys = ON;

CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  created_by TEXT,
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('americano', 'mexicano')),
  score_unit TEXT NOT NULL DEFAULT 'games' CHECK (score_unit IN ('games', 'points')),
  score_mode TEXT NOT NULL DEFAULT 'total' CHECK (score_mode IN ('total', 'target')),
  target_value INTEGER NOT NULL DEFAULT 6 CHECK (target_value BETWEEN 1 AND 99),
  start_time TEXT,
  end_time TEXT,
  min_players INTEGER CHECK (min_players IS NULL OR min_players >= 4),
  max_players INTEGER CHECK (max_players IS NULL OR max_players >= 4),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live', 'completed', 'archived')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0, 1)),
  created_at TEXT NOT NULL,
  CHECK (max_players IS NULL OR min_players IS NULL OR max_players >= min_players)
);

CREATE INDEX idx_tournaments_is_test ON tournaments (is_test);
CREATE INDEX idx_tournaments_event_date ON tournaments (event_date);

CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  court_count INTEGER NOT NULL DEFAULT 2 CHECK (court_count >= 1)
);

CREATE INDEX idx_groups_tournament_id ON groups (tournament_id);

CREATE TABLE courts (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 1),
  name TEXT NOT NULL,
  livestream_url TEXT CHECK (
    livestream_url IS NULL
    OR (
      livestream_url LIKE 'https://%'
      AND lower(livestream_url) NOT LIKE 'https://javascript:%'
    )
  ),
  UNIQUE (tournament_id, position)
);

CREATE INDEX idx_courts_tournament_id ON courts (tournament_id);

-- tournament_id is required so open tournaments (group_id IS NULL) can still own players.
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  group_id TEXT REFERENCES groups (id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  joined_from_round INTEGER NOT NULL DEFAULT 1 CHECK (joined_from_round >= 1)
);

CREATE INDEX idx_players_tournament_id ON players (tournament_id);
CREATE INDEX idx_players_group_id ON players (group_id);

CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  group_id TEXT REFERENCES groups (id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  pairing_mode TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_rounds_tournament_id ON rounds (tournament_id);
CREATE INDEX idx_rounds_group_id ON rounds (group_id);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  group_id TEXT REFERENCES groups (id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  court_number INTEGER NOT NULL CHECK (court_number >= 1),
  team_a_p1 TEXT NOT NULL,
  team_a_p2 TEXT NOT NULL,
  team_b_p1 TEXT NOT NULL,
  team_b_p2 TEXT NOT NULL,
  score_a INTEGER CHECK (score_a IS NULL OR score_a >= 0),
  score_b INTEGER CHECK (score_b IS NULL OR score_b >= 0),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'done')),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TEXT,
  updated_by TEXT
);

CREATE INDEX idx_matches_tournament_id ON matches (tournament_id);
CREATE INDEX idx_matches_group_round ON matches (group_id, round_number);

CREATE TABLE tournament_organizers (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'co_organizer')),
  name TEXT NOT NULL,
  note TEXT,
  token_hash TEXT,
  token_expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'active', 'revoked')),
  session_expires_at TEXT
);

CREATE INDEX idx_tournament_organizers_tournament ON tournament_organizers (tournament_id);
CREATE UNIQUE INDEX idx_tournament_organizers_token_hash
  ON tournament_organizers (token_hash)
  WHERE token_hash IS NOT NULL;
