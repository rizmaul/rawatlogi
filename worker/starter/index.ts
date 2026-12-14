// Starter app backend. Fully separate from Rawatlogi: its own D1 database, R2 bucket,
// MCP token and routes. The dispatcher (worker/index.ts) mounts it at /api/starter and /mcp/starter
// and hands it only Starter's own bindings.
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z, ZodError } from "zod";
import { isLoopback, tokenValid } from "./security";
import { handleMcp } from "./mcp";
import { notes, type StarterEnv } from "./notes";

export type { StarterEnv } from "./notes";

const LOCAL_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:8787",
  "http://127.0.0.1:8787",
];

const app = new Hono<{ Bindings: StarterEnv }>();
app.onError((err, c) => {
  if (err instanceof ZodError)
    return c.json({ error: err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") }, 400);
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error("[starter]", err.message);
  return c.json({ error: "The request failed. Check the local API terminal." }, 500);
});

// Access control: the same posture as Rawatlogi, implemented separately.
// Local mode serves loopback hosts and known dev origins only; production allows same-origin browsers.
app.use("/api/*", async (c, next) => {
  const mode = c.env.APP_MODE;
  if (mode !== "local" && mode !== "production")
    return c.json({ error: "APP_MODE must be local or production." }, 503);
  c.header("Cache-Control", "no-store");
  const origin = c.req.header("origin");
  if (mode === "local") {
    if (!isLoopback(c.req.url)) return c.json({ error: "Local mode accepts loopback hosts only." }, 503);
    if (origin && !LOCAL_ORIGINS.includes(origin)) return c.json({ error: "Origin not allowed" }, 403);
  } else if (origin && origin !== new URL(c.req.url).origin) {
    return c.json({ error: "Origin not allowed" }, 403);
  }
  if (c.req.header("sec-fetch-site") === "cross-site")
    return c.json({ error: "Cross-site requests are not allowed" }, 403);
  await next();
});

app.get("/api/health", (c) =>
  c.json({ ok: true, app: "starter", mode: c.env.APP_MODE, storage: !!c.env.BUCKET }),
);
app.get("/api/notes", async (c) => c.json({ notes: await notes.list(c.env.DB) }));
app.post("/api/notes", async (c) => c.json(await notes.create(c.env.DB, await c.req.json()), 201));
app.put("/api/notes/:id", async (c) =>
  c.json(await notes.update(c.env.DB, z.string().uuid().parse(c.req.param("id")), await c.req.json())),
);
app.delete("/api/notes/:id", async (c) =>
  c.json(await notes.remove(c.env.DB, z.string().uuid().parse(c.req.param("id")))),
);
app.all("/api/*", (c) => c.json({ error: "Endpoint not found" }, 404));

app.on(["GET", "DELETE"], "/mcp", (c) =>
  c.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "This server supports POST only (stateless)." } }, 405, {
    Allow: "POST",
  }),
);
app.post("/mcp", async (c) => {
  const deny = (status: 401 | 403, message: string) =>
    c.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message } }, status);
  if (c.env.APP_MODE === "local" && !isLoopback(c.req.url)) return deny(403, "Local mode accepts loopback hosts only.");
  const origin = c.req.header("origin");
  if (origin && !isLoopback(origin) && origin !== new URL(c.req.url).origin) return deny(403, "Origin not allowed");
  if (!(await tokenValid(c.req.header("authorization"), c.env.MCP_TOKEN))) {
    c.header("WWW-Authenticate", 'Bearer realm="starter-mcp"');
    return deny(401, "Unauthorized: send Authorization: Bearer <STARTER_MCP_TOKEN>.");
  }
  c.header("Cache-Control", "no-store");
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const out = await handleMcp(body, c.env);
  return out === null ? c.body(null, 202) : c.json(out);
});

export default app;
