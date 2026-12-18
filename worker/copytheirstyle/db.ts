// Shared database helpers for the Copy Their Style worker.
import { HTTPException } from "hono/http-exception";
import type { Brand, RecordItem } from "../../shared/copytheirstyle/model";

export type StyleEnv = {
  ASSETS?: Fetcher;
  APP_MODE: string;
  DB: D1Database;
  BUCKET?: R2Bucket;
  MCP_TOKEN?: string;
  // Gemini API key (Worker secret) and optional model override for look image generation.
  GEMINI_API_KEY?: string;
  GEMINI_IMAGE_MODEL?: string;
  // Optional model override for caption writing (default gemini-3.5-flash-lite).
  GEMINI_TEXT_MODEL?: string;
  // Generation requests allowed per Jakarta day (default 20).
  GEMINI_DAILY_LIMIT?: string;
  // Set only by the MCP handler on internal sub-requests; never present on real requests.
  MCP_INTERNAL?: boolean;
};
export type Kind = "product" | "look" | "post";
type Row = { id: string; kind: string; data: string; version: number; created_at: string; updated_at: string };

export const now = () => new Date().toISOString();
const item = <T>(r: Row): RecordItem<T> => ({
  id: r.id,
  data: JSON.parse(r.data),
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
export async function get<T>(db: D1Database, id: string, kind: Kind) {
  const r = await db.prepare("SELECT * FROM records WHERE id=? AND kind=?").bind(id, kind).first<Row>();
  if (!r) throw new HTTPException(404, { message: `${kind[0].toUpperCase() + kind.slice(1)} not found` });
  return item<T>(r);
}
export async function list<T>(db: D1Database, kind: Kind) {
  const r = await db.prepare("SELECT * FROM records WHERE kind=? ORDER BY updated_at DESC").bind(kind).all<Row>();
  return r.results.map(item<T>);
}
export const fail = (message: string): never => {
  throw new HTTPException(400, { message });
};

// ---- Brands: their own table, returned in the same envelope as records ----
type BrandRow = {
  id: string;
  name: string;
  logo_image_id: string | null;
  origin: Brand["origin"];
  price_tier: Brand["priceTier"];
  website: string;
  official_store: string;
  instagram: string;
  tiktok: string;
  description: string;
  notes: string;
  version: number;
  created_at: string;
  updated_at: string;
};
const brandItem = (r: BrandRow): RecordItem<Brand> => ({
  id: r.id,
  data: {
    name: r.name,
    logoImageId: r.logo_image_id,
    origin: r.origin,
    priceTier: r.price_tier,
    website: r.website,
    officialStore: r.official_store,
    instagram: r.instagram,
    tiktok: r.tiktok,
    description: r.description,
    notes: r.notes,
  },
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
/** Column values in the order of BRAND_COLUMNS. */
export const BRAND_COLUMNS = "name,logo_image_id,origin,price_tier,website,official_store,instagram,tiktok,description,notes";
export const brandValues = (b: Brand) => [b.name, b.logoImageId, b.origin, b.priceTier, b.website, b.officialStore, b.instagram, b.tiktok, b.description, b.notes];
export async function getBrand(db: D1Database, id: string) {
  const r = await db.prepare("SELECT * FROM brands WHERE id=?").bind(id).first<BrandRow>();
  if (!r) throw new HTTPException(404, { message: "Brand not found" });
  return brandItem(r);
}
export async function listBrands(db: D1Database) {
  const r = await db.prepare("SELECT * FROM brands ORDER BY name COLLATE NOCASE").all<BrandRow>();
  return r.results.map(brandItem);
}
