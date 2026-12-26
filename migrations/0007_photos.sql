-- Phase 2 tournament photos (Issue #11). Expand-only: adds the photos table and its indexes.
-- Image files live on Cloudinary; D1 stores delivery metadata and EXIF fields extracted in the browser.

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  cloudinary_id TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  caption TEXT,
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  bytes INTEGER CHECK (bytes IS NULL OR bytes > 0),
  mime_type TEXT NOT NULL DEFAULT 'image/webp' CHECK (mime_type = 'image/webp'),
  taken_at TEXT,
  camera_model TEXT,
  gps_lat REAL CHECK (gps_lat IS NULL OR (gps_lat >= -90 AND gps_lat <= 90)),
  gps_lng REAL CHECK (gps_lng IS NULL OR (gps_lng >= -180 AND gps_lng <= 180)),
  show_gps_public INTEGER NOT NULL DEFAULT 0 CHECK (show_gps_public IN (0, 1)),
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_photos_tournament_created ON photos (tournament_id, created_at);
CREATE INDEX IF NOT EXISTS idx_photos_is_test ON photos (is_test);
CREATE INDEX IF NOT EXISTS idx_photos_show_gps_public ON photos (show_gps_public);
