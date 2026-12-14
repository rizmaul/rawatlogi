-- Starter app database. Separate from Rawatlogi's database: nothing here references it.
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX notes_updated_at ON notes (updated_at DESC);
