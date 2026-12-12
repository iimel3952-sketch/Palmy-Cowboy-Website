-- Palmy Cowboy backend schema (SQLite).
-- Money is stored as integer cents. Timestamps are ISO-8601 UTC strings.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL,
  email         TEXT UNIQUE,
  -- Filled in only when a real auth provider is connected (see src/auth.js).
  auth_provider TEXT,
  auth_subject  TEXT,
  created_at    TEXT NOT NULL,
  UNIQUE (auth_provider, auth_subject)
);

CREATE TABLE IF NOT EXISTS listings (
  id          TEXT PRIMARY KEY,
  seller_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  category    TEXT NOT NULL CHECK (category IN
                ('Boots','Hats','Bootcut Jeans','Shirts','Belts','More')),
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  size        TEXT NOT NULL DEFAULT '',
  condition   TEXT NOT NULL DEFAULT 'Good'
                CHECK (condition IN ('New','Like New','Good','Worn')),
  location    TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image_url   TEXT,
  status      TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active','reserved','sold')),
  is_demo     INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listings_category ON listings(category, status);
CREATE INDEX IF NOT EXISTS idx_listings_seller   ON listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_listings_created  ON listings(created_at DESC);

CREATE TABLE IF NOT EXISTS offers (
  id           TEXT PRIMARY KEY,
  listing_id   TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  message      TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','accepted','declined','withdrawn')),
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_offers_listing ON offers(listing_id, status);
CREATE INDEX IF NOT EXISTS idx_offers_buyer   ON offers(buyer_id);

CREATE TABLE IF NOT EXISTS saved_listings (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, listing_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_listings(user_id, created_at DESC);
