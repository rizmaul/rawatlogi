import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import site from "../worker/index";
import { resolvePath } from "../src/shell/apps";

const json = async (r: Response | Promise<Response>): Promise<any> => (await r).json();
const RAWATLOGI_TOKEN = "r".repeat(40);
const STARTER_TOKEN = "s".repeat(40);

async function migrate(db: D1Database, dir: string, files: string[]) {
  for (const file of files)
    for (const statement of (await readFile(new URL(`../migrations/${dir}/${file}`, import.meta.url), "utf8"))
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean))
      await db.prepare(statement).run();
}

async function setup() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      name: "apps",
      modules: true,
      script: 'export default {fetch(){return new Response("test")}}',
      compatibilityDate: "2026-11-01",
      d1Databases: ["RAWATLOGI_DB", "STARTER_DB"],
      r2Buckets: ["RAWATLOGI_BUCKET", "STARTER_BUCKET"],
    }),
  );
  const rawatlogiDb = await mf.getD1Database("RAWATLOGI_DB");
  const starterDb = await mf.getD1Database("STARTER_DB");
  await migrate(rawatlogiDb, "rawatlogi", ["0001_initial.sql", "0002_sessions_settings.sql"]);
  await migrate(starterDb, "starter", ["0001_notes.sql"]);
  const env: any = {
    ASSETS: { fetch: async () => new Response("ui") },
    APP_MODE: "local",
    RAWATLOGI_DB: rawatlogiDb,
    RAWATLOGI_BUCKET: await mf.getR2Bucket("RAWATLOGI_BUCKET"),
    LOCAL_RUNNER_TOKEN: "runner",
    SETTINGS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    MCP_TOKEN: RAWATLOGI_TOKEN,
    STARTER_DB: starterDb,
    STARTER_BUCKET: await mf.getR2Bucket("STARTER_BUCKET"),
    STARTER_MCP_TOKEN: STARTER_TOKEN,
  };
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const call = async (path: string, init: RequestInit = {}) =>
    site.fetch(new Request("http://localhost" + path, init), env, ctx);
  const mcp = (app: string, token: string, method: string, params: unknown = {}) =>
    call("/mcp/" + app, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  return { mf, env, call, mcp, rawatlogiDb, starterDb };
}

test("site paths resolve to the picker, an app, a legacy redirect, or not found", () => {
  assert.deepEqual(resolvePath("/"), { kind: "picker" });
  const raw = resolvePath("/rawatlogi/products");
  assert.equal(raw.kind === "app" && raw.app.id, "rawatlogi");
  const starter = resolvePath("/starter/");
  assert.equal(starter.kind === "app" && starter.app.id, "starter");
  assert.deepEqual(resolvePath("/research/new", "?product=a"), { kind: "redirect", to: "/rawatlogi/research/new?product=a" });
  assert.deepEqual(resolvePath("/starterx"), { kind: "notFound" });
  assert.deepEqual(resolvePath("/nope"), { kind: "notFound" });
});

test("each app's API is mounted under its own prefix", async () => {
  const { mf, call } = await setup();
  try {
    const raw = await json(call("/api/rawatlogi/health"));
    assert.equal(raw.provider, "api");
    const starter = await json(call("/api/starter/health"));
    assert.deepEqual(starter, { ok: true, app: "starter", mode: "local", storage: true });
    // Legacy unprefixed endpoints still reach Rawatlogi.
    assert.equal((await json(call("/api/health"))).provider, "api");
    assert.equal((await call("/api/starter/state")).status, 404);
    assert.equal(await (await call("/starter")).text(), "ui");
  } finally {
    await mf.dispose();
  }
});

test("Starter notes live only in Starter's database", async () => {
  const { mf, call, rawatlogiDb, starterDb } = await setup();
  try {
    const created = await call("/api/starter/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "First", body: "Hello" }),
    });
    assert.equal(created.status, 201);
    const note = await json(created);
    const updated = await call("/api/starter/notes/" + note.id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Renamed", body: "" }),
    });
    assert.equal((await json(updated)).title, "Renamed");
    assert.equal((await starterDb.prepare("SELECT COUNT(*) n FROM notes").first<{ n: number }>())!.n, 1);
    const rawTables = await rawatlogiDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='notes'").all();
    assert.equal(rawTables.results.length, 0);
    const state = await json(call("/api/rawatlogi/state"));
    assert.equal(JSON.stringify(state).includes("Renamed"), false);
    const bad = await call("/api/starter/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "  " }),
    });
    assert.equal(bad.status, 400);
    assert.equal((await call("/api/starter/notes/" + note.id, { method: "DELETE" })).status, 200);
    assert.equal((await call("/api/starter/notes/" + note.id, { method: "DELETE" })).status, 404);
  } finally {
    await mf.dispose();
  }
});

test("each MCP endpoint accepts only its own app's token", async () => {
  const { mf, mcp } = await setup();
  try {
    assert.equal((await mcp("starter", RAWATLOGI_TOKEN, "tools/list")).status, 401);
    assert.equal((await mcp("rawatlogi", STARTER_TOKEN, "tools/list")).status, 401);
    const list = await json(mcp("starter", STARTER_TOKEN, "tools/list"));
    assert.deepEqual(
      list.result.tools.map((t: { name: string }) => t.name),
      ["list_notes", "create_note", "update_note", "delete_note"],
    );
    const created = await json(mcp("starter", STARTER_TOKEN, "tools/call", { name: "create_note", arguments: { title: "Via MCP" } }));
    assert.equal(created.result.isError, undefined);
    const listed = await json(mcp("starter", STARTER_TOKEN, "tools/call", { name: "list_notes", arguments: {} }));
    assert.match(listed.result.content[0].text, /Via MCP/);
    const raw = await json(mcp("rawatlogi", RAWATLOGI_TOKEN, "initialize", { protocolVersion: "2025-06-18" }));
    assert.equal(raw.result.serverInfo.name, "rawatlogi");
    const st = await json(mcp("starter", STARTER_TOKEN, "initialize", { protocolVersion: "2025-06-18" }));
    assert.equal(st.result.serverInfo.name, "starter");
  } finally {
    await mf.dispose();
  }
});
