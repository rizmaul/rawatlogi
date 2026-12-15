// Shared database helpers for the Copy Their Style worker.
import { HTTPException } from "hono/http-exception";
import type { RecordItem } from "../../shared/copytheirstyle/model";

export type StyleEnv = {
  ASSETS?: Fetcher;
  APP_MODE: string;
  DB: D1Database;
  BUCKET?: R2Bucket;
  MCP_TOKEN?: string;
  // Gemini API key (Worker secret) and optional model override for look image generation.
  GEMINI_API_KEY?: string;
  GEMINI_IMAGE_MODEL?: string;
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
