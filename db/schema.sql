-- CampusFix database schema (SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  role          TEXT    NOT NULL CHECK (role IN ('student', 'staff')),
  password_hash TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS requests (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT    NOT NULL CHECK (length(title) BETWEEN 5 AND 100),
  category        TEXT    NOT NULL,
  building        TEXT    NOT NULL,
  room            TEXT    NOT NULL,
  description     TEXT    NOT NULL CHECK (length(description) BETWEEN 10 AND 1000),
  priority        TEXT    NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status          TEXT    NOT NULL DEFAULT 'Open'
                          CHECK (status IN ('Open', 'In Progress', 'Resolved')),
  resolution_note TEXT,
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT    NOT NULL,
  updated_at      TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_requests_status   ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_category ON requests(category);
CREATE INDEX IF NOT EXISTS idx_requests_building ON requests(building);
