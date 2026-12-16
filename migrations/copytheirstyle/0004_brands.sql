-- Brands get their own table. Products link one by data.brandId (empty = no brand).
-- The relation is enforced by the worker: a product can only link an existing brand, and a
-- brand cannot be deleted while products use it.
CREATE TABLE IF NOT EXISTS brands (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL CHECK(length(trim(name)) > 0),
 logo_image_id TEXT,
 origin TEXT CHECK(origin IS NULL OR origin IN ('local','international')),
 price_tier TEXT CHECK(price_tier IS NULL OR price_tier IN ('budget','mid','premium','luxury')),
 website TEXT NOT NULL DEFAULT '',
 official_store TEXT NOT NULL DEFAULT '',
 instagram TEXT NOT NULL DEFAULT '',
 tiktok TEXT NOT NULL DEFAULT '',
 description TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS brands_name ON brands(name COLLATE NOCASE);
-- One brand row per distinct brand name already typed on products (case-insensitive).
INSERT INTO brands(id, name, created_at, updated_at)
SELECT lower(hex(randomblob(16))), MIN(trim(json_extract(data, '$.brand'))), MIN(created_at), MAX(updated_at)
FROM records
WHERE kind = 'product' AND trim(coalesce(json_extract(data, '$.brand'), '')) <> ''
GROUP BY lower(trim(json_extract(data, '$.brand')));
-- Replace each product's brand text with the link to its brand row. The version bump makes a
-- product form left open on the old shape reload instead of saving over the link.
UPDATE records
SET data = json_set(
      json_remove(data, '$.brand'),
      '$.brandId',
      coalesce((SELECT b.id FROM brands b WHERE lower(b.name) = lower(trim(json_extract(records.data, '$.brand')))), '')
    ),
    version = version + 1
WHERE kind = 'product';
