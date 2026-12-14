// Starter notes data access, shared by the HTTP routes and the MCP tools.
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export type StarterEnv = {
  APP_MODE: string;
  DB: D1Database;
  BUCKET?: R2Bucket;
  MCP_TOKEN?: string;
};

export const noteInput = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  body: z.string().max(10_000).default(""),
});
export type Note = { id: string; title: string; body: string; createdAt: string; updatedAt: string };
type NoteRow = { id: string; title: string; body: string; created_at: string; updated_at: string };
const toNote = (r: NoteRow): Note => ({
  id: r.id,
  title: r.title,
  body: r.body,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const notes = {
  async list(db: D1Database) {
    const r = await db.prepare("SELECT * FROM notes ORDER BY updated_at DESC").all<NoteRow>();
    return r.results.map(toNote);
  },
  async create(db: D1Database, input: unknown) {
    const { title, body } = noteInput.parse(input);
    const stamp = new Date().toISOString();
    const id = crypto.randomUUID();
    await db
      .prepare("INSERT INTO notes (id,title,body,created_at,updated_at) VALUES (?,?,?,?,?)")
      .bind(id, title, body, stamp, stamp)
      .run();
    return { id, title, body, createdAt: stamp, updatedAt: stamp } satisfies Note;
  },
  async update(db: D1Database, id: string, input: unknown) {
    const { title, body } = noteInput.parse(input);
    const stamp = new Date().toISOString();
    const r = await db
      .prepare("UPDATE notes SET title=?,body=?,updated_at=? WHERE id=? RETURNING *")
      .bind(title, body, stamp, id)
      .first<NoteRow>();
    if (!r) throw new HTTPException(404, { message: "Note not found" });
    return toNote(r);
  },
  async remove(db: D1Database, id: string) {
    const r = await db.prepare("DELETE FROM notes WHERE id=?").bind(id).run();
    if (!r.meta.changes) throw new HTTPException(404, { message: "Note not found" });
    return { ok: true };
  },
};
