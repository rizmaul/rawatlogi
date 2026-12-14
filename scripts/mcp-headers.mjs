// Prints the Authorization header for a local app's MCP server (used by .mcp.json headersHelper).
// Usage: node scripts/mcp-headers.mjs [TOKEN_VAR]  (MCP_TOKEN = Rawatlogi, COPYTHEIRSTYLE_MCP_TOKEN = Copy Their Style).
// Reads the token from .dev.vars at connect time so it is never copied into other config files.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const vars = readFileSync(resolve(root, ".dev.vars"), "utf8");
const name = process.argv[2] || "MCP_TOKEN";
if (!/^[A-Z_]+$/.test(name)) {
  console.error("Token variable name must be upper-case letters and underscores.");
  process.exit(1);
}
const token = vars.match(new RegExp(`^${name}\\s*=\\s*"?([^"\\r\\n]+)"?`, "m"))?.[1];
if (!token) {
  console.error(`${name} missing in .dev.vars. Run npm run setup.`);
  process.exit(1);
}
process.stdout.write(JSON.stringify({ Authorization: `Bearer ${token}` }));
