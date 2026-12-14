import { randomBytes } from "node:crypto";
import {
  existsSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  appendFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
if (!existsSync(".dev.vars"))
  writeFileSync(
    ".dev.vars",
    `LOCAL_RUNNER_TOKEN="${randomBytes(32).toString("hex")}"\n`,
  );
mkdirSync("dist", { recursive: true });
if (!/^SETTINGS_ENCRYPTION_KEY=/m.test(readFileSync(".dev.vars", "utf8")))
  appendFileSync(
    ".dev.vars",
    `\nSETTINGS_ENCRYPTION_KEY="${randomBytes(32).toString("base64")}"\n`,
  );
// Rawatlogi's MCP bearer token (http://127.0.0.1:8787/mcp/rawatlogi). Never printed.
if (!/^MCP_TOKEN=/m.test(readFileSync(".dev.vars", "utf8")))
  appendFileSync(
    ".dev.vars",
    `
MCP_TOKEN="${randomBytes(32).toString("base64url")}"
`,
  );
// Copy Their Style's own secrets, separate from Rawatlogi's: MCP token (/mcp/copytheirstyle),
// runner token and settings encryption key. Never printed.
for (const [name, value] of [
  ["COPYTHEIRSTYLE_MCP_TOKEN", () => randomBytes(32).toString("base64url")],
  ["COPYTHEIRSTYLE_RUNNER_TOKEN", () => randomBytes(32).toString("hex")],
  ["COPYTHEIRSTYLE_SETTINGS_ENCRYPTION_KEY", () => randomBytes(32).toString("base64")],
])
  if (!new RegExp(`^${name}=`, "m").test(readFileSync(".dev.vars", "utf8")))
    appendFileSync(".dev.vars", `\n${name}="${value()}"\n`);
if (!existsSync("dist/index.html"))
  writeFileSync(
    "dist/index.html",
    "<!doctype html><title>Apps</title><p>Run npm run dev for the dashboard.</p>",
  );
// Apply each app's migrations to its own local database.
for (const binding of ["RAWATLOGI_DB", "COPYTHEIRSTYLE_DB"]) {
  const r = spawnSync(
    process.execPath,
    [
      resolve("node_modules/wrangler/bin/wrangler.js"),
      "d1",
      "migrations",
      "apply",
      binding,
      "--local",
    ],
    { stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
}
