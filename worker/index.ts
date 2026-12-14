// Multi-app dispatcher. Each app is a separate Hono worker with its own bindings:
//   /api/rawatlogi/*  /mcp/rawatlogi  -> worker/rawatlogi (RAWATLOGI_DB, RAWATLOGI_BUCKET, MCP_TOKEN, ...)
//   /api/copytheirstyle/*  /mcp/copytheirstyle -> worker/copytheirstyle (COPYTHEIRSTYLE_DB, COPYTHEIRSTYLE_BUCKET,
//                                                  COPYTHEIRSTYLE_MCP_TOKEN, COPYTHEIRSTYLE_RUNNER_TOKEN, ...)
// An app only receives its own bindings, so it cannot read another app's database, bucket or secrets.
// Legacy unprefixed /api/* and /mcp still reach Rawatlogi so older runners, MCP registrations and
// stored image URLs keep working. Everything else is the shared single-page UI.
import rawatlogi, { type Env as RawatlogiEnv } from "./rawatlogi/index";
import copytheirstyle, { type StyleEnv } from "./copytheirstyle/index";

export type Env = {
  ASSETS: Fetcher;
  APP_MODE: string;
  // Rawatlogi
  RAWATLOGI_DB: D1Database;
  RAWATLOGI_BUCKET: R2Bucket;
  LOCAL_RUNNER_TOKEN: string;
  OPENAI_API_KEY?: string;
  SETTINGS_ENCRYPTION_KEY?: string;
  MCP_TOKEN?: string;
  // Copy Their Style
  COPYTHEIRSTYLE_DB: D1Database;
  COPYTHEIRSTYLE_BUCKET?: R2Bucket;
  COPYTHEIRSTYLE_RUNNER_TOKEN?: string;
  COPYTHEIRSTYLE_OPENAI_API_KEY?: string;
  COPYTHEIRSTYLE_SETTINGS_ENCRYPTION_KEY?: string;
  COPYTHEIRSTYLE_MCP_TOKEN?: string;
};

type AppFetch = { fetch: (request: Request, env: any, ctx: ExecutionContext) => Response | Promise<Response> };
type Mounted = { prefix: string; app: AppFetch; env: (env: Env) => object };

export const APPS: Record<"rawatlogi" | "copytheirstyle", Mounted> = {
  rawatlogi: {
    prefix: "rawatlogi",
    app: rawatlogi,
    env: (e): RawatlogiEnv => ({
      ASSETS: e.ASSETS,
      APP_MODE: e.APP_MODE,
      DB: e.RAWATLOGI_DB,
      BUCKET: e.RAWATLOGI_BUCKET,
      LOCAL_RUNNER_TOKEN: e.LOCAL_RUNNER_TOKEN,
      OPENAI_API_KEY: e.OPENAI_API_KEY,
      SETTINGS_ENCRYPTION_KEY: e.SETTINGS_ENCRYPTION_KEY,
      MCP_TOKEN: e.MCP_TOKEN,
    }),
  },
  copytheirstyle: {
    prefix: "copytheirstyle",
    app: copytheirstyle,
    env: (e): StyleEnv => ({
      APP_MODE: e.APP_MODE,
      DB: e.COPYTHEIRSTYLE_DB,
      BUCKET: e.COPYTHEIRSTYLE_BUCKET,
      LOCAL_RUNNER_TOKEN: e.COPYTHEIRSTYLE_RUNNER_TOKEN,
      OPENAI_API_KEY: e.COPYTHEIRSTYLE_OPENAI_API_KEY,
      SETTINGS_ENCRYPTION_KEY: e.COPYTHEIRSTYLE_SETTINGS_ENCRYPTION_KEY,
      MCP_TOKEN: e.COPYTHEIRSTYLE_MCP_TOKEN,
    }),
  },
};

/** Forward a request to an app, with the URL path rewritten to the app's own internal path. */
function forward(target: Mounted, request: Request, env: Env, ctx: ExecutionContext, path: string) {
  const url = new URL(request.url);
  url.pathname = path;
  return target.app.fetch(new Request(url, request), target.env(env), ctx);
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const { pathname } = new URL(request.url);
    for (const target of Object.values(APPS)) {
      const api = `/api/${target.prefix}`;
      if (pathname === api || pathname.startsWith(api + "/"))
        return forward(target, request, env, ctx, "/api" + pathname.slice(api.length));
      if (pathname === `/mcp/${target.prefix}`) return forward(target, request, env, ctx, "/mcp");
    }
    // Legacy endpoints from before the split belong to Rawatlogi.
    if (pathname === "/mcp" || pathname === "/api" || pathname.startsWith("/api/"))
      return forward(APPS.rawatlogi, request, env, ctx, pathname);
    if (pathname.startsWith("/mcp/"))
      return Response.json({ error: "Unknown app MCP endpoint" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
