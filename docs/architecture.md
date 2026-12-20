# Architecture and data reference

Rawatlogi is one of several apps on this site; see [multi-app](multi-app.md) for how apps are separated. Its pages live under `/rawatlogi`, its API under `/api/rawatlogi`, and its bindings are `RAWATLOGI_DB` and `RAWATLOGI_BUCKET`.

Rawatlogi uses React/TypeScript/Vite for the UI, Hono on Cloudflare Workers for the backend, D1 for structured data, R2 for uploaded product images, and a separate Node 24 API worker for generation.

```mermaid
flowchart LR
 UI[Product gallery and topic planner] --> API[Hono Worker]
 API --> DB[(D1 records, sessions, jobs, settings)]
 API --> R2[(R2 product images)]
 RUN[Node API worker] -->|Claim and heartbeat| API
 RUN -->|Exact configured model and effort| AI[Configured API gateway]
 RUN -->|Validated final results| API
```

Rawatlogi no longer runs AI itself: Claude writes drafts over MCP and `worker/rawatlogi/drafts.ts` validates and saves them. Copy Their Style works the same way: `worker/copytheirstyle/drafts.ts` saves drafts written by the user's LLM over MCP. The runner flow in the diagram above is historical; neither app runs it any more.

## Source ownership

- `src/apps/rawatlogi/pages`: library/studio, catalog, calendar, settings (backup).
- `src/apps/rawatlogi/components/ProductGallery.tsx`: image/name selection, search, pagination.
- `src/apps/rawatlogi/hooks/useWorkspace.tsx`: shared state, persistence actions, polling.
- `src/apps/rawatlogi/hooks/useRoute.ts` and `src/apps/rawatlogi/lib/routes.ts`: addressable paths and browser history.
- `src/apps/rawatlogi/lib/catalog.ts`: pure filtering/pagination.
- `worker/rawatlogi/index.ts`: records and image uploads.
- `worker/rawatlogi/drafts.ts`: validated draft saving (used by MCP).
- Copy Their Style: `worker/copytheirstyle/drafts.ts` (validated draft saving) and `shared/copytheirstyle/guidelines.ts` (fixed rules returned in MCP briefs).

## Data model

`records` contains products, evidence, and posts. Products store manual facts, affiliate URLs, and optional image IDs. Evidence links a product to a source, assessed claim, limitations and verdict. Products and evidence need no confirmation or approval: once saved they can be used in drafts. Posts link product/evidence to platform text, schedule, status, and published URL.

`jobs` stores queued/running/completed/failed work, immutable task snapshots, an ownership token, results/errors, and timestamps. `sessions` links each research/writing topic to one job, product, guidance, progress, sources, report or post IDs, and timestamps. `app_settings` contains encrypted API settings; it is not exported through public workspace state.

Migration 0002 adds sessions/settings without rebuilding or deleting existing records. Completion verifies current job ownership. Duplicate completion cannot create duplicate posts. Citation IDs must belong to actual supplied sources. Editing product content or linked evidence invalidates unpublished approvals; photo-only changes do not.

## Routes

Main routes are `/`, `/products`, `/products/:id`, `/research`, `/studio`, `/calendar`, `/settings`. New planners are `/research/new` and `/studio/new`, optionally with `?product=ID`. Session details are `/research/sessions/:id` and `/studio/sessions/:id`.

The visual shell is shared React navigation with distinct URLs, direct reload support, browser Back/Forward, and real links for native new-tab/copy behavior. Unknown routes and missing products have not-found views. Backend assets and Vite provide the route fallback.

See [API/session guide](api-sessions.md) for endpoint contracts, provider compatibility, research boundaries, and worker behavior. Production dashboard and API routes are public. Local mode remains limited to loopback hosts, and MCP requires its bearer token in both modes.

## Dashboard read endpoints

The Copy Their Style dashboard never loads the whole workspace in one response. Each page calls the endpoint for its kind, so one request stays small and cheap in Worker CPU on the free Cloudflare plan (all paths under `/api/copytheirstyle`):

- **Tables** `GET /tables/<kind>?q=&page=&pageSize=&…filters`: one page of lean rows, `{ items, total, page, pageSize, all }`. Search words, filters, counts and `LIMIT/OFFSET` run in D1 SQL (`json_extract`), and only the rows of the page are parsed in the Worker. `pageSize` is at most 50.
- **Details** `GET /details/<kind>/:id`: one full record plus the records it links to.
- **Summary** `GET /summary?from=`: counts and the next scheduled posts, for the overview, the navigation badge and the app picker.
- **Calendar** `GET /calendar?month=YYYY-MM`: the posts scheduled in that WIB month.

`GET /state` still returns everything, for the MCP server only. Rawatlogi's dashboard still loads its whole `/api/rawatlogi/state`.

Code: `worker/copytheirstyle/views.ts`, types in `shared/copytheirstyle/views.ts`.

| Page | Endpoint |
| --- | --- |
| Products | `tables/products` with `q, category, brand` (ID or `none`), `tagged` (`yes`/`no`/`flagged`), `role, aesthetic, occasion, colorFamily, season, formalityMin, formalityMax` |
| Brands | `tables/brands` with `q, origin`; a brand page lists its products with `tables/products?brand=<id>` |
| Looks / Writing | `tables/looks` with `q`; `tables/posts` with `q, platform, status` |
| Product, brand, look, post pages | `details/products/:id`, `details/brands/:id`, `details/looks/:id`, `details/posts/:id`; a new post starts from `details/posts/new?look=&product=` |
| Look piece picker | `options/products?q=&limit=` (at most 20 matches) |
| Product card drawing | `product-cards/missing?limit=&exclude=`: products with a photo and no card, a few at a time |

The brand list (`GET /brands`) is small and stays loaded for names and dropdowns. The client hook `useView(ws, path)` (`src/apps/copytheirstyle/useView.ts`) loads a page's endpoint and reloads it after every change.
