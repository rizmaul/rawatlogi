// Test harness: the whole multi-app site (worker/index.ts) on Miniflare D1/R2 with each app's migrations.
import { readdir, readFile } from "node:fs/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import site from "../worker/index";

export const json = async (r: Response | Promise<Response>): Promise<any> => (await r).json();
export const RAWATLOGI_TOKEN = "r".repeat(40);
export const STYLE_TOKEN = "c".repeat(40);
export const STYLE_RUNNER = "w".repeat(64);

async function migrate(db: D1Database, dir: string) {
  const folder = new URL(`../migrations/${dir}/`, import.meta.url);
  for (const file of (await readdir(folder)).filter((f) => f.endsWith(".sql")).sort())
    for (const statement of (await readFile(new URL(file, folder), "utf8"))
      .replace(/^--.*$/gm, "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean))
      await db.prepare(statement).run();
}

export async function setup() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      name: "apps",
      modules: true,
      script: 'export default {fetch(){return new Response("test")}}',
      compatibilityDate: "2026-11-01",
      d1Databases: ["RAWATLOGI_DB", "COPYTHEIRSTYLE_DB"],
      r2Buckets: ["RAWATLOGI_BUCKET", "COPYTHEIRSTYLE_BUCKET"],
    }),
  );
  const rawatlogiDb = await mf.getD1Database("RAWATLOGI_DB");
  const styleDb = await mf.getD1Database("COPYTHEIRSTYLE_DB");
  await migrate(rawatlogiDb, "rawatlogi");
  await migrate(styleDb, "copytheirstyle");
  const env: any = {
    ASSETS: { fetch: async () => new Response("ui") },
    APP_MODE: "local",
    RAWATLOGI_DB: rawatlogiDb,
    RAWATLOGI_BUCKET: await mf.getR2Bucket("RAWATLOGI_BUCKET"),
    LOCAL_RUNNER_TOKEN: "runner",
    SETTINGS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    MCP_TOKEN: RAWATLOGI_TOKEN,
    COPYTHEIRSTYLE_DB: styleDb,
    COPYTHEIRSTYLE_BUCKET: await mf.getR2Bucket("COPYTHEIRSTYLE_BUCKET"),
    COPYTHEIRSTYLE_RUNNER_TOKEN: STYLE_RUNNER,
    COPYTHEIRSTYLE_SETTINGS_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
    COPYTHEIRSTYLE_MCP_TOKEN: STYLE_TOKEN,
  };
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const call = async (path: string, init: RequestInit = {}) => site.fetch(new Request("http://localhost" + path, init), env, ctx);
  const send = (path: string, body: unknown, method = "POST", headers: Record<string, string> = {}) =>
    call(path, { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const mcp = (app: string, token: string, method: string, params: unknown = {}) =>
    send("/mcp/" + app, { jsonrpc: "2.0", id: 1, method, params }, "POST", { Authorization: "Bearer " + token });
  const tool = async (name: string, args: unknown) => {
    const r = await json(mcp("copytheirstyle", STYLE_TOKEN, "tools/call", { name, arguments: args }));
    const text = r.result.content[0].text;
    return { isError: !!r.result.isError, text, data: r.result.isError ? null : JSON.parse(text) };
  };
  return { mf, env, call, send, mcp, tool, rawatlogiDb, styleDb };
}
