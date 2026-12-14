-- Copy Their Style schema. Its own D1 database: nothing here is shared with Rawatlogi.
CREATE TABLE IF NOT EXISTS records (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('product','look','post')),
 data TEXT NOT NULL CHECK(json_valid(data)), version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS records_kind ON records(kind, updated_at);
CREATE TABLE IF NOT EXISTS jobs (
 id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('queued','running','completed','failed')),
 payload TEXT NOT NULL CHECK(json_valid(payload)), result TEXT, error TEXT,
 claim_token TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status, created_at);
CREATE TABLE IF NOT EXISTS app_settings (
 id TEXT PRIMARY KEY CHECK(id='ai'), data TEXT NOT NULL CHECK(json_valid(data)), updated_at TEXT NOT NULL
);
-- A session works on a look (styling or writing) or on a single product (writing).
CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('styling','writing')),
 product_id TEXT REFERENCES records(id), look_id TEXT REFERENCES records(id),
 topic TEXT NOT NULL CHECK(json_valid(topic)), guidance TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('queued','in_progress','completed','failed')), progress TEXT NOT NULL DEFAULT 'Queued',
 job_id TEXT NOT NULL UNIQUE REFERENCES jobs(id), result TEXT, error TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK((product_id IS NULL) <> (look_id IS NULL))
);
CREATE INDEX IF NOT EXISTS sessions_product ON sessions(product_id, kind, created_at);
CREATE INDEX IF NOT EXISTS sessions_look ON sessions(look_id, kind, created_at);
CREATE INDEX IF NOT EXISTS sessions_job ON sessions(job_id);
