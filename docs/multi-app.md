# Multiple apps on one site

**Classification: INTERNAL**

This repository hosts several separate apps behind one dev server and one Cloudflare Worker. Apps share only the outer shell, meaning the app picker at `/` and the app switcher. Each app has its own pages, API, database, file storage, MCP endpoint, token, code and styles.

| | Rawatlogi | Copy Their Style |
| --- | --- | --- |
| What it is | Evidence-based affiliate content studio | Fashion affiliate studio: looks to copy, marketplace products, posts for X, Threads, Facebook, Pinterest and TikTok |
| Pages | `/rawatlogi/...` | `/copytheirstyle/...` |
| API | `/api/rawatlogi/*` | `/api/copytheirstyle/*` |
| MCP | `/mcp/rawatlogi` with `MCP_TOKEN` | `/mcp/copytheirstyle` with `COPYTHEIRSTYLE_MCP_TOKEN` |
| D1 binding (local / production) | `RAWATLOGI_DB` (`affiliate-studio` / `rawatlogi-prod`) | `COPYTHEIRSTYLE_DB` (`copytheirstyle` / `copytheirstyle-prod`) |
| R2 binding (local / production) | `RAWATLOGI_BUCKET` (`rawatlogi-product-images` / `rawatlogi-prod-images`) | `COPYTHEIRSTYLE_BUCKET` (`copytheirstyle-images` / `copytheirstyle-prod-images`) |
| Other secrets | none (built-in AI removed; Claude drafts over MCP) | `COPYTHEIRSTYLE_SETTINGS_ENCRYPTION_KEY`, `COPYTHEIRSTYLE_RUNNER_TOKEN` |
| UI code | [src/apps/rawatlogi](../src/apps/rawatlogi) | [src/apps/copytheirstyle](../src/apps/copytheirstyle) |
| Worker code | [worker/rawatlogi](../worker/rawatlogi) | [worker/copytheirstyle](../worker/copytheirstyle) |
| Migrations | [migrations/rawatlogi](../migrations/rawatlogi) | [migrations/copytheirstyle](../migrations/copytheirstyle) |
| Look | Sidebar, DM Sans/Manrope, green and cream | Top bar, Fraunces/Inter, clay, ink, paper and blush |

Code that only Rawatlogi uses stays where it was: `shared/*.ts`, `scripts/*.mjs` (runner, prompts, image tools) and `brand/`. Copy Their Style keeps its own copies in `shared/copytheirstyle/` and `scripts/copytheirstyle/`; it only reuses generic helpers (URL and Jakarta-time parsing, `callAI`, the job pool).

## Copy Their Style workflow

1. **Products**: add items from TikTok Shop, Shopee, Tokopedia, Lazada or another marketplace with their affiliate link, and tick that you checked the listing.
2. **Looks**: describe an outfit to copy and list its pieces. Each piece links to a product as an *exact item* (needs a note on how it was confirmed) or *similar*. A look must be approved before posts can use it.
3. **Find pieces with AI** (styling session): suggests catalogue products per piece plus marketplace search queries for missing ones. The AI cannot see photos, so it works from the written description.
4. **Write posts** (writing session): one draft each for X, Threads, Facebook, Pinterest and TikTok. Only the linked products' affiliate URLs are allowed; TikTok and Pinterest captions carry no URLs (Pinterest uses the pin link, TikTok the yellow basket), and every post with products needs an *afiliasi* disclosure before approval.

AI jobs run through `npm run runner:style`, using the API key saved in Copy Their Style's own Settings.

## How isolation works

- **Access control (backend):** [worker/index.ts](../worker/index.ts) is a dispatcher. It strips the app prefix and forwards each request to that app's Hono worker, passing **only that app's bindings** (for example Copy Their Style receives `DB = COPYTHEIRSTYLE_DB` and `MCP_TOKEN = COPYTHEIRSTYLE_MCP_TOKEN`). An app cannot read another app's database, bucket or secrets, even through a bug in its own routes.
- **MCP tokens:** each endpoint accepts only its own app's token. A Rawatlogi token is rejected at `/mcp/copytheirstyle` and the reverse. `tests/apps.test.ts` covers this.
- **Frontend:** [src/main.tsx](../src/main.tsx) reads the URL and loads only that app's bundle and CSS. The switcher uses plain links, so changing app reloads the page and no state, code or styles carry over. Shared shell styles in [src/shell/shell.css](../src/shell/shell.css) are scoped to `.shell-*` classes.
- **Legacy URLs:** old Rawatlogi links (`/products`, `/research`, `/studio`, `/calendar`, `/settings`) redirect to `/rawatlogi/...`. Unprefixed `/api/*` and `/mcp` still reach Rawatlogi so older runners, MCP registrations and image URLs keep working. Remove these aliases once nothing uses them.

## Local setup

`npm run setup` creates any missing tokens in `.dev.vars`, including `COPYTHEIRSTYLE_MCP_TOKEN`, `COPYTHEIRSTYLE_RUNNER_TOKEN` and `COPYTHEIRSTYLE_SETTINGS_ENCRYPTION_KEY`, and applies each app's migrations to its own local database. `npm run dev` serves everything at http://127.0.0.1:5173.

[.mcp.json](../.mcp.json) registers both `rawatlogi` and `copytheirstyle` MCP servers for Claude Code. Each one reads its own token through `scripts/mcp-headers.mjs <TOKEN_VAR>`.

## Production

`npm run check:production` fails until every app has its own provisioned D1 database and R2 bucket. To enable Copy Their Style in production, run each of these in PowerShell:

```powershell
npx wrangler d1 create copytheirstyle-prod
```

```powershell
npx wrangler r2 bucket create copytheirstyle-prod-images
```

```powershell
npx wrangler secret put COPYTHEIRSTYLE_MCP_TOKEN --env production
```

```powershell
npx wrangler secret put COPYTHEIRSTYLE_SETTINGS_ENCRYPTION_KEY --env production
```

Then paste the new database ID into `env.production` → `COPYTHEIRSTYLE_DB` in `wrangler.jsonc`. As with Rawatlogi, Copy Their Style's production pages and API are public with no login (access-control risk); only its MCP endpoint needs a token.

## Adding another app

1. Pick an ID and prefix, then add an entry to [src/shell/apps.ts](../src/shell/apps.ts).
2. Create `src/apps/<id>/main.tsx` exporting `mount(root)`, plus its own components and CSS.
3. Create `worker/<id>/index.ts` (a Hono app using `/api/*` and `/mcp` internally), then add it to `APPS` in [worker/index.ts](../worker/index.ts) with its own env mapping.
4. Add `<ID>_DB` / `<ID>_BUCKET` bindings with distinct `database_id`s and `migrations/<id>`. Update `db:local`, `db:production`, `scripts/setup.mjs` and `scripts/check-production.mjs`.
5. Add isolation tests next to `tests/apps.test.ts`.
