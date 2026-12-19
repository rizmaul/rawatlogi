# Multiple apps on one site

**Classification: INTERNAL**

This repository hosts several separate apps behind one dev server and one Cloudflare Worker. Apps share only the outer shell, meaning the app picker at `/` and the app switcher. Each app has its own pages, API, database, file storage, MCP endpoint, token, code and styles.

| | Rawatlogi | Copy Their Style |
| --- | --- | --- |
| What it is | Evidence-based affiliate content studio | Fashion affiliate studio: looks to copy, marketplace products, posts for X, Threads, Facebook, Pinterest and TikTok |
| Pages | `/rawatlogi/...` | `/copytheirstyle/...` |
| API | `/api/rawatlogi/*` | `/api/copytheirstyle/*` |
| MCP | `/mcp/rawatlogi` with `MCP_TOKEN` | `/mcp/copytheirstyle` with the same `MCP_TOKEN` |
| D1 binding (local / production) | `RAWATLOGI_DB` (`affiliate-studio` / `rawatlogi-prod`) | `COPYTHEIRSTYLE_DB` (`copytheirstyle` / `copytheirstyle-prod`) |
| R2 binding (local / production) | `RAWATLOGI_BUCKET` (`rawatlogi-product-images` / `rawatlogi-prod-images`) | `COPYTHEIRSTYLE_BUCKET` (`copytheirstyle-images` / `copytheirstyle-prod-images`) |
| Other secrets | none (built-in AI removed; Claude drafts over MCP) | none (no built-in AI; your LLM works over MCP) |
| UI code | [src/apps/rawatlogi](../src/apps/rawatlogi) | [src/apps/copytheirstyle](../src/apps/copytheirstyle) |
| Worker code | [worker/rawatlogi](../worker/rawatlogi) | [worker/copytheirstyle](../worker/copytheirstyle) |
| Migrations | [migrations/rawatlogi](../migrations/rawatlogi) | [migrations/copytheirstyle](../migrations/copytheirstyle) |
| Look | Sidebar, DM Sans/Manrope, green and cream | Top bar, Fraunces/Inter, clay, ink, paper and blush |

Code that only Rawatlogi uses stays where it was: `shared/*.ts`, `scripts/*.mjs` (runner, prompts, image tools) and `brand/`. Copy Their Style keeps its own code in `shared/copytheirstyle/`; it only reuses generic helpers (URL and Jakarta-time parsing, image type checks).

## Copy Their Style workflow

Like Rawatlogi, Copy Their Style does no writing or styling AI of its own. That thinking happens in your own LLM, connected to `/mcp/copytheirstyle`, and the app stores and validates the results. The one exception is look images, which the app generates itself with Gemini (step 6). The dashboard loads its data once when opened and again after each change or when you press Refresh (no background polling).

1. **Brands**: each brand is its own row in the `brands` table (name, logo, origin, price tier, website, official store, Instagram/TikTok handles, description, notes). Names are unique, case-insensitive. The Brands page lists them in a table; a brand's page shows its products, looks and posts. A brand with products cannot be deleted.
2. **Products**: add items from TikTok Shop, Shopee, Tokopedia, Lazada or another marketplace with their affiliate link, pick their brand (or create one inline), and tick that you checked the listing. Migration 0004 turned the old free-text brand on each product into linked brand rows.
3. **Looks**: describe an outfit to copy and list its pieces. Each piece links to a product as an *exact item* (needs a note on how it was confirmed) or *similar*. A look must be approved before posts can use it.
4. **Find pieces** (your LLM): `get_styling_brief` returns the look, the catalogue and the styling guidelines; the LLM saves the pieces you accept with `update_look`.
5. **Write posts** (your LLM): `get_writing_brief` returns the products, guidelines and platform budgets; `save_drafts` creates one draft each for X, Threads, Facebook, Pinterest and TikTok. Only the linked products' affiliate URLs are allowed; TikTok and Pinterest captions carry no URLs (Pinterest uses the pin link, TikTok the yellow basket), and every post with products needs an *afiliasi* disclosure.

6. **Generate look images** (Gemini, in the app): on a saved look, choose the linked products under *Generated images* and press *Generate images*. The worker sends the products' photos with the fixed prompt in [shared/copytheirstyle/lookImagePrompt.ts](../shared/copytheirstyle/lookImagePrompt.ts) to `gemini-nano-banana-3` (Interactions API, 9:16, 2K), stores each returned image in the app's bucket and adds it to the look. Removing an image on the look page deletes it when you save. Setup:
   - `GEMINI_API_KEY`: the Gemini API key. Locally, add `GEMINI_API_KEY="…"` to `.dev.vars` and restart `npm run dev`. In production, run `npx wrangler secret put GEMINI_API_KEY --env production`. Without the key, the button reports that generation is off.
   - `GEMINI_IMAGE_MODEL` (optional var): overrides the model ID.
   - `GEMINI_TEXT_MODEL` (optional var, default `gemini-3.5-flash-lite`): the model that writes captions.
   - `GEMINI_DAILY_LIMIT` (optional var, default 20): the number of generation requests allowed per Jakarta day. The production API has no login, so this cap limits how much quota a stranger can spend.

6. **Product cards** (in the browser, automatic): every product with a photo gets a 9:16 card showing the photo, brand, name, short description and price, to post alongside the looks that use it. The dashboard draws it on a canvas ([src/apps/copytheirstyle/productCard.ts](../src/apps/copytheirstyle/productCard.ts)) and saves it as `card` on the product. Whenever the dashboard is open it draws cards that are missing or out of date, including for products added by your LLM over MCP. The product page shows the card with **Download** and **Regenerate**. Change the layout and bump `LAYOUT_VERSION` to redraw every card.

7. **Product photos** (product page): a product holds up to 20 photos; `imageId` is the thumbnail and is always one of `images`. Click a photo to make a **white-background mockup** of it (Gemini, `POST /api/copytheirstyle/products/:id/mockup`, prompt in [shared/copytheirstyle/productMockupPrompt.ts](../shared/copytheirstyle/productMockupPrompt.ts); counts toward `GEMINI_DAILY_LIMIT`), **set it as the thumbnail**, **draw the product card** from it, or **delete** it. The product's **Description** is the full listing text; your LLM reads it in `get_product` and the briefs, and it is never printed on the card.
8. **Create a post from a look**: on a saved look, *Create a post* lets you choose up to 5 of its generated images. The new post starts with them, followed by each linked product's card (or its thumbnail when it has no card). A post's images are kept in order with the post; download them to post by hand.

9. **Post on several platforms at once**: on a new post, tick the platforms (X, Threads, Facebook, Pinterest, TikTok). Each gets its own caption editor, and *Save* creates one post per ticked platform, sharing the images, products, schedule and status. *Create captions* (`POST /api/copytheirstyle/captions`) sends the look, its products and the writing guidelines to Gemini, fills the editors (nothing is saved) and checks the result with the same rules as `save_drafts`. If a check fails, the request is retried once with the failed checks, and anything still failing is listed for you to fix. Each click counts once toward `GEMINI_DAILY_LIMIT`.

10. **Delete**: brand, product, look and post pages have a *Delete* button in the header. The Looks, Products, Brands and Writing lists have *Select*: tick rows (clicking a row ticks it; ticks survive paging and search), *Select all shown*, then *Delete selected*. Both use `POST /api/copytheirstyle/delete` (up to 100 items; MCP: `delete_records`). Posts are deleted first, then looks, products and brands, so a look can go with its posts in one batch. The traceability rules still apply: published posts are kept, and a look with posts, a product used by a look or post, or a brand with products is refused and listed with the reason.

The look and product pages have "Ask LLM to…" buttons that copy a ready-made request naming these tools, to paste into your LLM.

## How isolation works

- **Access control (backend):** [worker/index.ts](../worker/index.ts) is a dispatcher. It strips the app prefix and forwards each request to that app's Hono worker, passing **only that app's bindings** (for example Copy Their Style receives `DB = COPYTHEIRSTYLE_DB`). An app cannot read another app's database or bucket, even through a bug in its own routes. The one exception is the MCP bearer token: both apps check the same `MCP_TOKEN`, so one LLM connection setup reaches both. Whoever holds it can read and change both workspaces.
- **MCP tokens:** each endpoint accepts only its own app's token. A Rawatlogi token is rejected at `/mcp/copytheirstyle` and the reverse. `tests/apps.test.ts` covers this.
- **Frontend:** [src/main.tsx](../src/main.tsx) reads the URL and loads only that app's bundle and CSS. The switcher uses plain links, so changing app reloads the page and no state, code or styles carry over. Shared shell styles in [src/shell/shell.css](../src/shell/shell.css) are scoped to `.shell-*` classes.
- **Legacy URLs:** old Rawatlogi links (`/products`, `/research`, `/studio`, `/calendar`, `/settings`) redirect to `/rawatlogi/...`. Unprefixed `/api/*` and `/mcp` still reach Rawatlogi so older runners, MCP registrations and image URLs keep working. Remove these aliases once nothing uses them.

## Local setup

`npm run setup` creates `MCP_TOKEN` in `.dev.vars` if it is missing (one token for both apps' MCP), and applies each app's migrations to its own local database. `npm run dev` serves everything at http://127.0.0.1:5173.

[.mcp.json](../.mcp.json) registers both `rawatlogi` and `copytheirstyle` MCP servers for Claude Code. Both read the same `MCP_TOKEN` through `scripts/mcp-headers.mjs`.

## Production

`npm run check:production` fails until every app has its own provisioned D1 database and R2 bucket. To enable Copy Their Style in production, run each of these in PowerShell:

```powershell
npx wrangler d1 create copytheirstyle-prod
```

```powershell
npx wrangler r2 bucket create copytheirstyle-prod-images
```

Then paste the new database ID into `env.production` → `COPYTHEIRSTYLE_DB` in `wrangler.jsonc`. As with Rawatlogi, Copy Their Style's production pages and API are public with no login (access-control risk); only its MCP endpoint needs a token.

## Adding another app

1. Pick an ID and prefix, then add an entry to [src/shell/apps.ts](../src/shell/apps.ts).
2. Create `src/apps/<id>/main.tsx` exporting `mount(root)`, plus its own components and CSS.
3. Create `worker/<id>/index.ts` (a Hono app using `/api/*` and `/mcp` internally), then add it to `APPS` in [worker/index.ts](../worker/index.ts) with its own env mapping.
4. Add `<ID>_DB` / `<ID>_BUCKET` bindings with distinct `database_id`s and `migrations/<id>`. Update `db:local`, `db:production`, `scripts/setup.mjs` and `scripts/check-production.mjs`.
5. Add isolation tests next to `tests/apps.test.ts`.
