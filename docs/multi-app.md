# Multiple apps on one site

**Classification: INTERNAL**

This repository hosts several separate apps behind one dev server and one Cloudflare Worker. Apps share only the outer shell, meaning the app picker at `/` and the app switcher. Each app has its own pages, API, database, file storage, MCP endpoint, token, code and styles.

| | Rawatlogi | Starter |
| --- | --- | --- |
| What it is | Evidence-based affiliate content studio | Blank app with an example notes list |
| Pages | `/rawatlogi/...` | `/starter` |
| API | `/api/rawatlogi/*` | `/api/starter/*` |
| MCP | `/mcp/rawatlogi` with `MCP_TOKEN` | `/mcp/starter` with `STARTER_MCP_TOKEN` |
| D1 binding (local / production) | `RAWATLOGI_DB` (`affiliate-studio` / `rawatlogi-prod`) | `STARTER_DB` (`starter` / `starter-prod`) |
| R2 binding (local / production) | `RAWATLOGI_BUCKET` (`rawatlogi-product-images` / `rawatlogi-prod-images`) | `STARTER_BUCKET` (`starter-files` / `starter-prod-files`) |
| Other secrets | `SETTINGS_ENCRYPTION_KEY`, `LOCAL_RUNNER_TOKEN` | none |
| UI code | [src/apps/rawatlogi](../src/apps/rawatlogi) | [src/apps/starter](../src/apps/starter) |
| Worker code | [worker/rawatlogi](../worker/rawatlogi) | [worker/starter](../worker/starter) |
| Migrations | [migrations/rawatlogi](../migrations/rawatlogi) | [migrations/starter](../migrations/starter) |
| Look | Sidebar, DM Sans/Manrope, green and cream | Dark top bar, system font, indigo and slate |

Code that only Rawatlogi uses stays where it was: `shared/`, `scripts/` (runner, prompts, image tools) and `brand/`.

## How isolation works

- **Access control (backend):** [worker/index.ts](../worker/index.ts) is a dispatcher. It strips the app prefix and forwards each request to that app's Hono worker, passing **only that app's bindings** (for example Starter receives `DB = STARTER_DB` and `MCP_TOKEN = STARTER_MCP_TOKEN`). An app cannot read another app's database, bucket or secrets, even through a bug in its own routes.
- **MCP tokens:** each endpoint accepts only its own app's token. A Rawatlogi token is rejected at `/mcp/starter` and the reverse. `tests/apps.test.ts` covers this.
- **Frontend:** [src/main.tsx](../src/main.tsx) reads the URL and loads only that app's bundle and CSS. The switcher uses plain links, so changing app reloads the page and no state, code or styles carry over. Shared shell styles in [src/shell/shell.css](../src/shell/shell.css) are scoped to `.shell-*` classes.
- **Legacy URLs:** old Rawatlogi links (`/products`, `/research`, `/studio`, `/calendar`, `/settings`) redirect to `/rawatlogi/...`. Unprefixed `/api/*` and `/mcp` still reach Rawatlogi so older runners, MCP registrations and image URLs keep working. Remove these aliases once nothing uses them.

## Local setup

`npm run setup` creates any missing tokens in `.dev.vars`, including `STARTER_MCP_TOKEN`, and applies each app's migrations to its own local database. `npm run dev` serves everything at http://127.0.0.1:5173.

[.mcp.json](../.mcp.json) registers both `rawatlogi` and `starter` MCP servers for Claude Code. Each one reads its own token through `scripts/mcp-headers.mjs <TOKEN_VAR>`.

## Production

`npm run check:production` fails until every app has its own provisioned D1 database and R2 bucket. To enable Starter in production, run each of these in PowerShell:

```powershell
npx wrangler d1 create starter-prod
```

```powershell
npx wrangler r2 bucket create starter-prod-files
```

```powershell
npx wrangler secret put STARTER_MCP_TOKEN --env production
```

Then paste the new database ID into `env.production` → `STARTER_DB` in `wrangler.jsonc`. As with Rawatlogi, Starter's production pages and API are public with no login (access-control risk); only its MCP endpoint needs a token.

## Adding another app

1. Pick an ID and prefix, then add an entry to [src/shell/apps.ts](../src/shell/apps.ts).
2. Create `src/apps/<id>/main.tsx` exporting `mount(root)`, plus its own components and CSS.
3. Create `worker/<id>/index.ts` (a Hono app using `/api/*` and `/mcp` internally), then add it to `APPS` in [worker/index.ts](../worker/index.ts) with its own env mapping.
4. Add `<ID>_DB` / `<ID>_BUCKET` bindings with distinct `database_id`s and `migrations/<id>`. Update `db:local`, `db:production`, `scripts/setup.mjs` and `scripts/check-production.mjs`.
5. Add isolation tests next to `tests/apps.test.ts`.
