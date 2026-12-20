// Read endpoints for the dashboard, one per kind of page, so no page loads the whole workspace:
//   /api/tables/<kind>       one filtered, sorted page of lean rows (filters, counts and paging run in D1)
//   /api/details/<kind>/:id  one record with the records it links to
//   /api/summary, /api/calendar, /api/options/products, /api/product-cards/missing
// Only the rows of the page are parsed in the Worker; large catalogues cost SQL time, not Worker CPU.
// /api/state stays for the MCP server.
import type { Hono } from "hono";
import { z } from "zod";
import { categories, marketplaces, platforms, type Look, type Post, type Product, type RecordItem } from "../../shared/copytheirstyle/model";
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type BrandDetail,
  type BrandRow,
  type BrandTable,
  type CalendarPost,
  type LookDetail,
  type LookTileRow,
  type PostDetail,
  type PostRow,
  type ProductDetail,
  type ProductOption,
  type ProductRow,
  type ProductTable,
  type Summary,
} from "../../shared/copytheirstyle/views";
import { get, getBrand, type StyleEnv } from "./db";

type Row = { id: string; kind: string; data: string; version: number; created_at: string; updated_at: string };
const item = <T>(r: Row): RecordItem<T> => ({ id: r.id, data: JSON.parse(r.data), version: r.version, createdAt: r.created_at, updatedAt: r.updated_at });

/** WHERE clause builder: conditions with their bind values, in order. */
class Where {
  parts: string[] = [];
  binds: unknown[] = [];
  add(sql: string, ...binds: unknown[]) {
    this.parts.push(sql);
    this.binds.push(...binds);
    return this;
  }
  get sql() {
    return this.parts.length ? " WHERE " + this.parts.join(" AND ") : "";
  }
  /** Every word of the query must appear in the lower-cased haystack expression. */
  words(haystack: string, query: string) {
    for (const w of query.toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0, 8)) this.add(`instr(${haystack}, ?) > 0`, w);
    return this;
  }
}

const paging = z.object({
  page: z.coerce.number().int().min(1).max(100000).catch(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).catch(DEFAULT_PAGE_SIZE),
  q: z.string().max(200).catch(""),
});
function pageOf(c: { req: { query: () => Record<string, string> } }, pageSize = DEFAULT_PAGE_SIZE) {
  const p = paging.parse({ pageSize, ...c.req.query() });
  return { ...p, offset: (p.page - 1) * p.pageSize };
}
async function count(db: D1Database, sql: string, binds: unknown[] = []) {
  return (await db.prepare(sql).bind(...binds).first<{ n: number }>())?.n ?? 0;
}
async function rows<T = Row>(db: D1Database, sql: string, binds: unknown[] = []) {
  return (await db.prepare(sql).bind(...binds).all<T>()).results;
}
const j = (path: string, alias = "r") => `json_extract(${alias}.data,'$.${path}')`;
const text = (path: string, alias = "r") => `coalesce(${j(path, alias)},'')`;
const marketplaceLabel = (alias = "r") =>
  `CASE ${j("marketplace", alias)} ${Object.entries(marketplaces)
    .map(([k, v]) => `WHEN '${k}' THEN '${v.toLowerCase()}'`)
    .join(" ")} ELSE '' END`;
/** Looks whose pieces link the product with this id expression. */
const looksUsing = (idExpr: string) =>
  `(SELECT count(*) FROM records l WHERE l.kind='look' AND EXISTS (SELECT 1 FROM json_each(l.data,'$.pieces') pc WHERE json_extract(pc.value,'$.productId')=${idExpr}))`;

// ---- Lean rows ----
type ProductRowSql = Row & { brand_name: string | null; looks: number };
function productRow(r: ProductRowSql): ProductRow {
  const d: Product = JSON.parse(r.data);
  const t = d.styleTags;
  return {
    id: r.id,
    version: r.version,
    name: d.name,
    brandId: d.brandId ?? "",
    brandName: r.brand_name ?? "",
    variant: d.variant ?? "",
    category: d.category,
    colors: d.colors ?? "",
    marketplace: d.marketplace,
    price: d.price ?? null,
    confirmed: !!d.confirmed,
    imageId: d.imageId ?? null,
    styleTags: t ? { colorFamily: t.colorFamily, formality: t.formality, aesthetics: t.aesthetics, flags: t.flags } : null,
    looks: r.looks,
  };
}
/** A look tile; its photo is the reference image, else the first linked product's photo. */
async function lookTiles(db: D1Database, looks: Row[]): Promise<LookTileRow[]> {
  const parsed = looks.map((r) => ({ id: r.id, d: JSON.parse(r.data) as Look }));
  const firstIds = parsed.map(({ d }) => (d.imageId ? "" : (d.pieces.find((p) => p.productId)?.productId ?? ""))).filter(Boolean);
  const photos = new Map<string, string | null>();
  if (firstIds.length)
    for (const p of await rows<{ id: string; imageId: string | null }>(
      db,
      `SELECT id, json_extract(data,'$.imageId') AS imageId FROM records WHERE kind='product' AND id IN (${firstIds.map(() => "?").join(",")})`,
      firstIds,
    ))
      photos.set(p.id, p.imageId);
  return parsed.map(({ id, d }) => {
    const linked = d.pieces.filter((p) => p.productId);
    return {
      id,
      title: d.title,
      inspiration: d.inspiration ?? "",
      aesthetic: d.aesthetic ?? null,
      photo: d.imageId ?? photos.get(linked[0]?.productId ?? "") ?? null,
      pieces: d.pieces.length,
      linked: linked.length,
      approved: !!d.approved,
    };
  });
}
/** Post rows with their subject (look title, else first product name). */
async function postRows(db: D1Database, posts: Row[]): Promise<PostRow[]> {
  const parsed = posts.map((r) => ({ id: r.id, d: JSON.parse(r.data) as Post }));
  const ids = [...new Set(parsed.map(({ d }) => d.lookId || d.productIds[0] || "").filter(Boolean))];
  const names = new Map<string, string>();
  if (ids.length)
    for (const r of await rows<{ id: string; name: string }>(
      db,
      `SELECT id, coalesce(json_extract(data,'$.title'), json_extract(data,'$.name'), '') AS name FROM records WHERE kind IN ('look','product') AND id IN (${ids.map(() => "?").join(",")})`,
      ids,
    ))
      names.set(r.id, r.name);
  return parsed.map(({ id, d }) => ({
    id,
    title: d.title,
    platform: d.platform,
    status: d.status,
    scheduledAt: d.scheduledAt ?? null,
    firstSegment: (d.segments[0] ?? "").slice(0, 300),
    subject: names.get(d.lookId || d.productIds[0] || "") ?? "",
  }));
}
async function productsByIds(db: D1Database, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return [];
  const found = await rows(db, `SELECT * FROM records WHERE kind='product' AND id IN (${unique.map(() => "?").join(",")})`, unique);
  const byId = new Map(found.map((r) => [r.id, item<Product>(r)]));
  return unique.map((id) => byId.get(id)).filter((p): p is RecordItem<Product> => !!p);
}

// ---- Query filters ----
const productFilters = z.object({
  category: z.enum(categories).optional().catch(undefined),
  brand: z.string().max(100).optional().catch(undefined), // brand ID, or "none"
  tagged: z.enum(["yes", "no", "flagged"]).optional().catch(undefined),
  role: z.string().max(40).optional().catch(undefined),
  colorFamily: z.string().max(40).optional().catch(undefined),
  aesthetic: z.string().max(40).optional().catch(undefined),
  occasion: z.string().max(40).optional().catch(undefined),
  season: z.string().max(20).optional().catch(undefined),
  formalityMin: z.coerce.number().int().min(1).max(5).optional().catch(undefined),
  formalityMax: z.coerce.number().int().min(1).max(5).optional().catch(undefined),
});
function productWhere(f: z.infer<typeof productFilters>, q: string) {
  const w = new Where().add("r.kind='product'");
  if (f.category) w.add(`${j("category")}=?`, f.category);
  if (f.brand === "none") w.add(`${text("brandId")}=''`);
  else if (f.brand) w.add(`${j("brandId")}=?`, f.brand);
  const tags = "json_type(r.data,'$.styleTags')='object'";
  if (f.tagged === "yes") w.add(tags);
  if (f.tagged === "no") w.add(`coalesce(json_type(r.data,'$.styleTags'),'null')='null'`);
  if (f.tagged === "flagged") w.add(`coalesce(json_array_length(r.data,'$.styleTags.flags'),0) > 0`);
  if (f.role || f.colorFamily || f.aesthetic || f.occasion || f.season || f.formalityMin || f.formalityMax) w.add(tags);
  if (f.role) w.add(`${j("styleTags.role")}=?`, f.role);
  if (f.colorFamily) w.add(`${j("styleTags.colorFamily")}=?`, f.colorFamily);
  if (f.aesthetic) w.add(`EXISTS (SELECT 1 FROM json_each(r.data,'$.styleTags.aesthetics') WHERE value=?)`, f.aesthetic);
  if (f.occasion) w.add(`EXISTS (SELECT 1 FROM json_each(r.data,'$.styleTags.occasions') WHERE value=?)`, f.occasion);
  // "All year" pieces suit either season.
  if (f.season) w.add(`${j("styleTags.season")} IN (?, 'all')`, f.season);
  if (f.formalityMin) w.add(`${j("styleTags.formality")} >= ?`, f.formalityMin);
  if (f.formalityMax) w.add(`${j("styleTags.formality")} <= ?`, f.formalityMax);
  w.words(
    `lower(${text("name")}||' '||coalesce(b.name,'')||' '||${text("variant")}||' '||${text("colors")}||' '||${text("category")}||' '||${marketplaceLabel()})`,
    q,
  );
  return w;
}

export function registerViewRoutes(app: Hono<{ Bindings: StyleEnv }>) {
  // ---- Tables ----
  app.get("/api/tables/products", async (c) => {
    const db = c.env.DB;
    const { page, pageSize, offset, q } = pageOf(c);
    const w = productWhere(productFilters.parse(c.req.query()), q);
    const from = `FROM records r LEFT JOIN brands b ON b.id=${j("brandId")}${w.sql}`;
    const [total, all, tagged, found] = await Promise.all([
      count(db, `SELECT count(*) AS n ${from}`, w.binds),
      count(db, "SELECT count(*) AS n FROM records WHERE kind='product'"),
      count(db, "SELECT count(*) AS n FROM (SELECT 1 FROM records WHERE kind='product' AND json_type(data,'$.styleTags')='object' LIMIT 1)"),
      rows<ProductRowSql>(
        db,
        `SELECT r.*, b.name AS brand_name, ${looksUsing("r.id")} AS looks ${from} ORDER BY r.updated_at DESC LIMIT ? OFFSET ?`,
        [...w.binds, pageSize, offset],
      ),
    ]);
    return c.json({ items: found.map(productRow), total, page, pageSize, all, hasTags: tagged > 0 } satisfies ProductTable);
  });

  app.get("/api/tables/brands", async (c) => {
    const db = c.env.DB;
    const { page, pageSize, offset, q } = pageOf(c);
    const origin = z.enum(["local", "international"]).optional().catch(undefined).parse(c.req.query("origin"));
    const w = new Where();
    if (origin) w.add("b.origin=?", origin);
    w.words(
      `lower(b.name||' '||b.instagram||' '||b.tiktok||' '||b.description||' '||CASE b.price_tier WHEN 'budget' THEN 'budget' WHEN 'mid' THEN 'mid-range' WHEN 'premium' THEN 'premium' WHEN 'luxury' THEN 'luxury' ELSE '' END)`,
      q,
    );
    const ofBrand = "p.kind='product' AND json_extract(p.data,'$.brandId')=b.id";
    const [total, all, unbranded, found] = await Promise.all([
      count(db, `SELECT count(*) AS n FROM brands b${w.sql}`, w.binds),
      count(db, "SELECT count(*) AS n FROM brands"),
      count(db, "SELECT count(*) AS n FROM records WHERE kind='product' AND coalesce(json_extract(data,'$.brandId'),'')=''"),
      rows<{ id: string; products: number; looks: number; min_price: number | null; max_price: number | null }>(
        db,
        `SELECT b.id,
          (SELECT count(*) FROM records p WHERE ${ofBrand}) AS products,
          (SELECT min(json_extract(p.data,'$.price')) FROM records p WHERE ${ofBrand}) AS min_price,
          (SELECT max(json_extract(p.data,'$.price')) FROM records p WHERE ${ofBrand}) AS max_price,
          (SELECT count(*) FROM records l WHERE l.kind='look' AND EXISTS (
            SELECT 1 FROM json_each(l.data,'$.pieces') pc JOIN records p ON p.id=json_extract(pc.value,'$.productId') WHERE ${ofBrand})) AS looks
         FROM brands b${w.sql} ORDER BY b.name COLLATE NOCASE LIMIT ? OFFSET ?`,
        [...w.binds, pageSize, offset],
      ),
    ]);
    const brands = await Promise.all(found.map((r) => getBrand(db, r.id)));
    const items: BrandRow[] = found.map((r, i) => ({
      id: r.id,
      data: brands[i].data,
      products: r.products,
      looks: r.looks,
      minPrice: r.min_price,
      maxPrice: r.max_price,
    }));
    return c.json({ items, total, page, pageSize, all, unbranded } satisfies BrandTable);
  });

  app.get("/api/tables/looks", async (c) => {
    const db = c.env.DB;
    const { page, pageSize, offset, q } = pageOf(c, 12);
    const w = new Where()
      .add("r.kind='look'")
      .words(
        `lower(${text("title")}||' '||${text("inspiration")}||' '||${text("occasion")}||' '||${text("description")}||' '||coalesce((SELECT group_concat(json_extract(pc.value,'$.piece'),' ') FROM json_each(r.data,'$.pieces') pc),''))`,
        q,
      );
    const [total, all, found] = await Promise.all([
      count(db, `SELECT count(*) AS n FROM records r${w.sql}`, w.binds),
      count(db, "SELECT count(*) AS n FROM records WHERE kind='look'"),
      rows(db, `SELECT r.* FROM records r${w.sql} ORDER BY r.updated_at DESC LIMIT ? OFFSET ?`, [...w.binds, pageSize, offset]),
    ]);
    return c.json({ items: await lookTiles(db, found), total, page, pageSize, all });
  });

  app.get("/api/tables/posts", async (c) => {
    const db = c.env.DB;
    const { page, pageSize, offset, q } = pageOf(c);
    const platform = z.enum(platforms).optional().catch(undefined).parse(c.req.query("platform"));
    const status = z.enum(["draft", "approved", "published"]).optional().catch(undefined).parse(c.req.query("status"));
    const w = new Where().add("r.kind='post'");
    if (platform) w.add(`${j("platform")}=?`, platform);
    if (status) w.add(`${j("status")}=?`, status);
    w.words(
      `lower(${text("title")}||' '||coalesce((SELECT group_concat(s.value,' ') FROM json_each(r.data,'$.segments') s),'')||' '||` +
        `coalesce((SELECT json_extract(l.data,'$.title') FROM records l WHERE l.kind='look' AND l.id=${j("lookId")}),'')||' '||` +
        `coalesce((SELECT group_concat(json_extract(p.data,'$.name'),' ') FROM json_each(r.data,'$.productIds') pi JOIN records p ON p.kind='product' AND p.id=pi.value),''))`,
      q,
    );
    const [total, all, found] = await Promise.all([
      count(db, `SELECT count(*) AS n FROM records r${w.sql}`, w.binds),
      count(db, "SELECT count(*) AS n FROM records WHERE kind='post'"),
      rows(db, `SELECT r.* FROM records r${w.sql} ORDER BY r.updated_at DESC LIMIT ? OFFSET ?`, [...w.binds, pageSize, offset]),
    ]);
    return c.json({ items: await postRows(db, found), total, page, pageSize, all });
  });

  // ---- Details ----
  app.get("/api/details/products/:id", async (c) => {
    const db = c.env.DB;
    const product = await get<Product>(db, c.req.param("id"), "product");
    const looks = await rows(
      db,
      `SELECT l.* FROM records l WHERE l.kind='look' AND EXISTS (SELECT 1 FROM json_each(l.data,'$.pieces') pc WHERE json_extract(pc.value,'$.productId')=?) ORDER BY l.updated_at DESC`,
      [product.id],
    );
    return c.json({
      product,
      looks: looks.map((r) => {
        const d: Look = JSON.parse(r.data);
        return { id: r.id, title: d.title, inspiration: d.inspiration ?? "", piece: d.pieces.find((x) => x.productId === product.id)?.piece ?? "" };
      }),
    } satisfies ProductDetail);
  });

  app.get("/api/details/brands/:id", async (c) => {
    const db = c.env.DB;
    const brand = await getBrand(db, c.req.param("id"));
    const ofBrand = "p.kind='product' AND json_extract(p.data,'$.brandId')=?";
    const [stats, looks] = await Promise.all([
      db
        .prepare(`SELECT count(*) AS n, min(json_extract(p.data,'$.price')) AS lo, max(json_extract(p.data,'$.price')) AS hi FROM records p WHERE ${ofBrand}`)
        .bind(brand.id)
        .first<{ n: number; lo: number | null; hi: number | null }>(),
      rows<Row & { pieces: string | null }>(
        db,
        `SELECT l.*, (SELECT json_group_array(json_extract(pc.value,'$.piece')) FROM json_each(l.data,'$.pieces') pc JOIN records p ON p.id=json_extract(pc.value,'$.productId') WHERE ${ofBrand}) AS pieces
         FROM records l WHERE l.kind='look' AND EXISTS (SELECT 1 FROM json_each(l.data,'$.pieces') pc JOIN records p ON p.id=json_extract(pc.value,'$.productId') WHERE ${ofBrand})
         ORDER BY l.updated_at DESC`,
        [brand.id, brand.id],
      ),
    ]);
    return c.json({
      brand,
      products: stats?.n ?? 0,
      minPrice: stats?.lo ?? null,
      maxPrice: stats?.hi ?? null,
      looks: looks.map((r) => {
        const d: Look = JSON.parse(r.data);
        return { id: r.id, title: d.title, inspiration: d.inspiration ?? "", pieces: JSON.parse(r.pieces ?? "[]") };
      }),
    } satisfies BrandDetail);
  });

  app.get("/api/details/looks/:id", async (c) => {
    const db = c.env.DB;
    const look = await get<Look>(db, c.req.param("id"), "look");
    const [products, posts] = await Promise.all([
      productsByIds(db, look.data.pieces.map((p) => p.productId)),
      rows(db, `SELECT r.* FROM records r WHERE r.kind='post' AND ${j("lookId")}=? ORDER BY r.updated_at DESC`, [look.id]),
    ]);
    return c.json({
      look,
      products,
      posts: posts.map((r) => {
        const d: Post = JSON.parse(r.data);
        return { id: r.id, title: d.title, platform: d.platform, status: d.status, firstSegment: (d.segments[0] ?? "").slice(0, 300) };
      }),
    } satisfies LookDetail);
  });

  // /details/posts/new?look=&product= gives what a new post starts from.
  app.get("/api/details/posts/:id", async (c) => {
    const db = c.env.DB;
    const id = c.req.param("id");
    const post = id === "new" ? null : await get<Post>(db, id, "post");
    const lookId = post ? post.data.lookId : (c.req.query("look") ?? "");
    const look = lookId ? await get<Look>(db, lookId, "look").catch((e) => (post ? null : Promise.reject(e))) : null;
    const productIds = post ? post.data.productIds : look ? look.data.pieces.map((p) => p.productId) : [c.req.query("product") ?? ""];
    return c.json({ post, look, products: await productsByIds(db, productIds) } satisfies PostDetail);
  });

  // ---- Overview, calendar, pickers ----
  app.get("/api/summary", async (c) => {
    const db = c.env.DB;
    const from = z.string().datetime().optional().catch(undefined).parse(c.req.query("from"));
    const post = (cond: string) => `SELECT count(*) AS n FROM records r WHERE r.kind='post' AND ${cond}`;
    const scheduled = `${j("scheduledAt")} IS NOT NULL AND ${j("status")}!='published'`;
    const [products, looks, brands, posts, drafts, approved, sched, upcoming, recent] = await Promise.all([
      count(db, "SELECT count(*) AS n FROM records WHERE kind='product'"),
      count(db, "SELECT count(*) AS n FROM records WHERE kind='look'"),
      count(db, "SELECT count(*) AS n FROM brands"),
      count(db, post("1")),
      count(db, post(`${j("status")}='draft'`)),
      count(db, post(`${j("status")}='approved'`)),
      count(db, post(scheduled)),
      rows(
        db,
        `SELECT r.* FROM records r WHERE r.kind='post' AND ${scheduled}${from ? ` AND julianday(${j("scheduledAt")}) >= julianday(?)` : ""} ORDER BY julianday(${j("scheduledAt")}) LIMIT 5`,
        from ? [from] : [],
      ),
      rows(db, "SELECT * FROM records WHERE kind='look' ORDER BY updated_at DESC LIMIT 3"),
    ]);
    return c.json({
      counts: { products, looks, brands, posts, drafts, approved, scheduled: sched },
      upcoming: await postRows(db, upcoming),
      recentLooks: await lookTiles(db, recent),
    } satisfies Summary);
  });

  // Posts scheduled in one month (WIB).
  app.get("/api/calendar", async (c) => {
    const month = z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use month=YYYY-MM")
      .parse(c.req.query("month"));
    const [y, m] = month.split("-").map(Number);
    const start = new Date(Date.UTC(y, m - 1, 1) - 7 * 3600000).toISOString();
    const end = new Date(Date.UTC(y, m, 1) - 7 * 3600000).toISOString();
    const found = await rows<{ id: string; title: string; platform: CalendarPost["platform"]; status: CalendarPost["status"]; scheduledAt: string }>(
      c.env.DB,
      `SELECT r.id, ${j("title")} AS title, ${j("platform")} AS platform, ${j("status")} AS status, ${j("scheduledAt")} AS scheduledAt
       FROM records r WHERE r.kind='post' AND ${j("scheduledAt")} IS NOT NULL
         AND julianday(${j("scheduledAt")}) >= julianday(?) AND julianday(${j("scheduledAt")}) < julianday(?)
       ORDER BY julianday(${j("scheduledAt")})`,
      [start, end],
    );
    return c.json({ month, posts: found satisfies CalendarPost[] });
  });

  // Product search for pickers (the look editor's piece links): at most 20 lean matches.
  app.get("/api/options/products", async (c) => {
    const { q } = pageOf(c);
    const limit = z.coerce.number().int().min(1).max(20).catch(20).parse(c.req.query("limit"));
    const w = new Where().add("r.kind='product'").words(`lower(${text("name")}||' '||coalesce(b.name,'')||' '||${text("variant")}||' '||${text("category")})`, q);
    const found = await rows<ProductOption>(
      c.env.DB,
      `SELECT r.id, ${text("name")} AS name, ${text("variant")} AS variant, coalesce(b.name,'') AS brandName, ${j("imageId")} AS imageId, ${j("price")} AS price
       FROM records r LEFT JOIN brands b ON b.id=${j("brandId")}${w.sql} ORDER BY ${j("name")} COLLATE NOCASE LIMIT ?`,
      [...w.binds, limit],
    );
    return c.json(found);
  });

  // Products with a photo and no card yet; the dashboard draws their cards a few at a time.
  app.get("/api/product-cards/missing", async (c) => {
    const limit = z.coerce.number().int().min(1).max(10).catch(5).parse(c.req.query("limit"));
    const exclude = (c.req.query("exclude") ?? "").split(",").filter((v) => v && v.length <= 100).slice(0, 200);
    const found = await rows(
      c.env.DB,
      `SELECT * FROM records WHERE kind='product' AND json_extract(data,'$.card') IS NULL AND json_extract(data,'$.imageId') IS NOT NULL
       ${exclude.length ? `AND id NOT IN (${exclude.map(() => "?").join(",")})` : ""} ORDER BY updated_at DESC LIMIT ?`,
      [...exclude, limit],
    );
    return c.json(found.map(item<Product>));
  });
}
