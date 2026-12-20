// Copy Their Style worker: fashion affiliate studio with its own database, bucket and MCP token.
// It stores and validates only; all thinking happens in the user's own LLM over MCP. Mounted by worker/index.ts at /api/copytheirstyle and /mcp/copytheirstyle.
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z, ZodError } from "zod";
import { imageContentType, MAX_IMAGE_BYTES } from "../../shared/images";
import {
  lookSchema,
  postSchema,
  productSchema,
  linksInText,
  urlsIn,
  type Look,
  type Post,
  type Product,
} from "../../shared/copytheirstyle/model";
import { isLoopback } from "./security";
import { fail, get, getBrand, list, listBrands, now, type Kind, type StyleEnv } from "./db";
export type { StyleEnv } from "./db";
import { registerDraftRoutes } from "./drafts";
import { deleteBrand, registerBrandRoutes } from "./brands";
import { registerMcp } from "./mcp";
import { registerViewRoutes } from "./views";
import { generateImages, generateJson } from "./gemini";
import { captionPrompt, captionSchema } from "../../shared/copytheirstyle/captionPrompt";
import { writingContractIssues } from "../../shared/copytheirstyle/writing";
import { aestheticKeys, seriesKeys } from "../../shared/copytheirstyle/brand";
import { platforms, type Platform } from "../../shared/copytheirstyle/model";
import { lookImagePrompt } from "../../shared/copytheirstyle/lookImagePrompt";
import { productMockupPrompt } from "../../shared/copytheirstyle/productMockupPrompt";
import {
  MAX_GENERATED_IMAGES,
  MAX_PRODUCT_IMAGES,
  normalizeProductImages,
  type GeneratedImage,
  type ProductImage,
} from "../../shared/copytheirstyle/model";

const app = new Hono<{ Bindings: StyleEnv }>();
const imageKey = (id: string) => "images/" + id;

app.onError((err, c) => {
  if (err instanceof ZodError)
    return c.json({ error: err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") }, 400);
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err.message);
  return c.json({ error: "The request failed. Check the local API terminal." }, 500);
});

const LOCAL_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8787", "http://127.0.0.1:8787"];
app.use("/api/*", async (c, next) => {
  const mode = c.env.APP_MODE;
  if (mode !== "local" && mode !== "production") return c.json({ error: "APP_MODE must be local or production." }, 503);
  c.header("Cache-Control", "no-store");
  if (c.env.MCP_INTERNAL === true) return next();
  const origin = c.req.header("origin");
  if (mode === "local") {
    if (!isLoopback(c.req.url)) return c.json({ error: "Local mode accepts loopback hosts only." }, 503);
    if (origin && !LOCAL_ORIGINS.includes(origin)) return c.json({ error: "Origin not allowed" }, 403);
  } else if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: "Origin not allowed" }, 403);
  if (c.req.header("sec-fetch-site") === "cross-site") return c.json({ error: "Cross-site requests are not allowed" }, 403);
  await next();
});

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    app: "copytheirstyle",
    mode: c.env.APP_MODE,
    storage: !!c.env.BUCKET,
    imageGeneration: !!c.env.GEMINI_API_KEY,
    timeZone: "Asia/Jakarta",
  }),
);

// ---- Images (product photos, look references, post images) ----
app.post("/api/images", async (c) => {
  if (!c.env.BUCKET) throw new HTTPException(503, { message: "Image storage is not active. Restart the local API." });
  if (Number(c.req.header("content-length") || 0) > MAX_IMAGE_BYTES)
    throw new HTTPException(413, { message: "Choose an image smaller than 5 MB." });
  const reader = c.req.raw.body?.getReader();
  if (!reader) return fail("Choose an image to upload.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_IMAGE_BYTES) throw new HTTPException(413, { message: "Choose an image smaller than 5 MB." });
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const contentType = imageContentType(bytes);
  if (!contentType) throw new HTTPException(415, { message: "Use a JPEG, PNG, or WebP image." });
  const id = crypto.randomUUID();
  await c.env.BUCKET.put(imageKey(id), bytes, { httpMetadata: { contentType }, customMetadata: { uploadedAt: now() } });
  return c.json({ id, contentType, size }, 201);
});
app.get("/api/images/:id", async (c) => {
  const id = z.string().uuid().parse(c.req.param("id"));
  const object = await c.env.BUCKET?.get(imageKey(id));
  if (!object) throw new HTTPException(404, { message: "Image not found" });
  c.header("Content-Type", object.httpMetadata?.contentType || "application/octet-stream");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Cache-Control", "private, max-age=3600");
  return c.body(object.body);
});
async function imageReferenced(db: D1Database, id: string) {
  const logo = await db.prepare("SELECT id FROM brands WHERE logo_image_id=?").bind(id).first();
  if (logo) return true;
  const row = await db
    .prepare(
      "SELECT id FROM records WHERE (kind IN ('product','look') AND json_extract(data,'$.imageId')=?1) OR (kind='product' AND (json_extract(data,'$.card.imageId')=?1 OR EXISTS (SELECT 1 FROM json_each(json_extract(data,'$.images')) WHERE json_extract(value,'$.imageId')=?1))) OR (kind='post' AND EXISTS (SELECT 1 FROM json_each(json_extract(data,'$.images')) WHERE value=?1)) OR (kind='look' AND EXISTS (SELECT 1 FROM json_each(json_extract(data,'$.generatedImages')) WHERE json_extract(value,'$.imageId')=?1)) OR (kind='post' AND EXISTS (SELECT 1 FROM json_each(json_extract(data,'$.segmentImages')) WHERE value=?1)) LIMIT 1",
    )
    .bind(id)
    .first();
  return !!row;
}
async function cleanupImages(env: StyleEnv, ids: (string | null | undefined)[]) {
  for (const id of new Set(ids.filter((v): v is string => !!v)))
    if (!(await imageReferenced(env.DB, id))) await env.BUCKET?.delete(imageKey(id));
}
app.delete("/api/images/:id", async (c) => {
  const id = z.string().uuid().parse(c.req.param("id"));
  if (await imageReferenced(c.env.DB, id)) return c.json({ kept: true });
  await c.env.BUCKET?.delete(imageKey(id));
  return c.json({ deleted: true });
});
async function requireImage(env: StyleEnv, id: string | null | undefined, what: string) {
  if (id && (!env.BUCKET || !(await env.BUCKET.head(imageKey(id)))))
    fail(`The ${what} is unavailable. Upload it again before saving.`);
}

const productImageIds = (p: Partial<Product>) => [p.imageId, p.card?.imageId, ...(p.images ?? []).map((i) => i.imageId)];
const lookImageIds = (look: Partial<Look>) => [
  look.imageId,
  ...(look.generatedImages ?? []).map((g) => g.imageId),
];

// ---- Look image generation (Gemini) ----
// Sends the chosen products' photos with the fixed look prompt, stores every returned image in the
// bucket and appends it to the look. The look's other fields are untouched, so posts stay approved.
const MAX_REFERENCE_BYTES = 14 * 1024 * 1024;
/** Count one request against today's cap (Asia/Jakarta day); refuse once the cap is reached. */
async function countGeneration(env: StyleEnv) {
  if (!env.GEMINI_API_KEY) return; // generateImages reports that generation is off
  const limit = Math.max(0, Number.parseInt(env.GEMINI_DAILY_LIMIT ?? "", 10) || 20);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const result = await env.DB.prepare(
    "INSERT INTO image_generation_usage(day,count) VALUES(?1,1) ON CONFLICT(day) DO UPDATE SET count=count+1 WHERE count < ?2",
  )
    .bind(day, limit)
    .run();
  if (!result.meta.changes || limit === 0)
    throw new HTTPException(429, { message: `The daily limit of ${limit} Gemini generations (images and captions) is reached. Try again tomorrow.` });
}
app.post("/api/looks/:id/images", async (c) => {
  const { productIds } = z
    .object({ productIds: z.array(z.string().min(1).max(100)).min(1, "Choose at least one product").max(10, "Choose at most 10 products") })
    .parse(await c.req.json());
  if (!c.env.BUCKET) throw new HTTPException(503, { message: "Image storage is not active. Restart the local API." });
  const look = await get<Look>(c.env.DB, c.req.param("id"), "look");
  if ((look.data.generatedImages ?? []).length >= MAX_GENERATED_IMAGES)
    fail(`This look already has ${MAX_GENERATED_IMAGES} generated images. Remove some first.`);
  const linked = new Set(look.data.pieces.map((p) => p.productId).filter(Boolean));
  const ids = [...new Set(productIds)];
  const products = await Promise.all(ids.map((id) => get<Product>(c.env.DB, id, "product")));
  const references = [];
  let total = 0;
  for (const product of products) {
    if (!linked.has(product.id)) fail(`"${product.data.name}" is not one of this look's pieces.`);
    const object = product.data.imageId ? await c.env.BUCKET.get(imageKey(product.data.imageId)) : null;
    if (!object) fail(`"${product.data.name}" has no photo. Add a product photo first.`);
    const bytes = new Uint8Array(await object!.arrayBuffer());
    total += bytes.byteLength;
    if (total > MAX_REFERENCE_BYTES) fail("The product photos are too large together (over 14 MB). Choose fewer products.");
    references.push({ mimeType: imageContentType(bytes) ?? "image/jpeg", bytes });
  }
  await countGeneration(c.env);
  const prompt = lookImagePrompt(products.map((p) => p.data), look.data);
  const images = await generateImages({ apiKey: c.env.GEMINI_API_KEY, model: c.env.GEMINI_IMAGE_MODEL }, prompt, references);

  const stamp = now();
  const added: GeneratedImage[] = [];
  for (const image of images) {
    const contentType = imageContentType(image.bytes);
    if (!contentType) continue;
    const imageId = crypto.randomUUID();
    await c.env.BUCKET.put(imageKey(imageId), image.bytes, {
      httpMetadata: { contentType },
      customMetadata: { uploadedAt: stamp, source: "gemini", lookId: look.id },
    });
    added.push({ imageId, productIds: ids, createdAt: stamp });
  }
  if (!added.length) fail("Gemini returned images in a format that cannot be stored. Try again.");
  // Append with a version check; retry if the look was saved meanwhile.
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await get<Look>(c.env.DB, look.id, "look");
    const generatedImages = [...added, ...(current.data.generatedImages ?? [])].slice(0, MAX_GENERATED_IMAGES);
    const result = await c.env.DB.prepare("UPDATE records SET data=?,version=version+1,updated_at=? WHERE id=? AND kind='look' AND version=?")
      .bind(JSON.stringify({ ...current.data, generatedImages }), now(), look.id, current.version)
      .run();
    if (result.meta.changes) return c.json({ look: await get<Look>(c.env.DB, look.id, "look"), generated: added.length }, 201);
  }
  await cleanupImages(c.env, added.map((g) => g.imageId));
  throw new HTTPException(409, { message: "The look kept changing while saving the images. Try again." });
});

// ---- Product mockup (Gemini) ----
// Turns one product photo into a clean white-background product shot and adds it to the product's
// photos. The thumbnail and the card are left as they are.
app.post("/api/products/:id/mockup", async (c) => {
  const { imageId } = z.object({ imageId: z.string().uuid() }).parse(await c.req.json());
  if (!c.env.BUCKET) throw new HTTPException(503, { message: "Image storage is not active. Restart the local API." });
  const product = await get<Product>(c.env.DB, c.req.param("id"), "product");
  const images = normalizeProductImages(product.data).images;
  if (!images.some((img) => img.imageId === imageId)) fail("That photo is not one of this product's photos.");
  if (images.length >= MAX_PRODUCT_IMAGES) fail(`A product holds at most ${MAX_PRODUCT_IMAGES} photos. Delete one first.`);
  const object = await c.env.BUCKET.get(imageKey(imageId));
  if (!object) fail("The photo is missing from storage. Upload it again.");
  const bytes = new Uint8Array(await object!.arrayBuffer());
  await countGeneration(c.env);
  const brand = product.data.brandId ? (await getBrand(c.env.DB, product.data.brandId).catch(() => null))?.data.name ?? "" : "";
  const [result] = await generateImages(
    { apiKey: c.env.GEMINI_API_KEY, model: c.env.GEMINI_IMAGE_MODEL },
    productMockupPrompt({ ...product.data, brand }),
    [{ mimeType: imageContentType(bytes) ?? "image/jpeg", bytes }],
    { aspectRatio: "1:1" },
  );
  const contentType = imageContentType(result.bytes);
  if (!contentType) fail("Gemini returned an image in a format that cannot be stored. Try again.");
  const newId = crypto.randomUUID();
  await c.env.BUCKET.put(imageKey(newId), result.bytes, {
    httpMetadata: { contentType: contentType! },
    customMetadata: { uploadedAt: now(), source: "gemini-mockup", productId: product.id },
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await get<Product>(c.env.DB, product.id, "product");
    const data = normalizeProductImages(current.data);
    const at = data.images.findIndex((img) => img.imageId === imageId);
    const next = [...data.images];
    next.splice(at < 0 ? next.length : at + 1, 0, { imageId: newId, source: "mockup" });
    const saved = await c.env.DB.prepare("UPDATE records SET data=?,version=version+1,updated_at=? WHERE id=? AND kind='product' AND version=?")
      .bind(JSON.stringify({ ...data, images: next.slice(0, MAX_PRODUCT_IMAGES) }), now(), product.id, current.version)
      .run();
    if (saved.meta.changes) return c.json({ product: await get<Product>(c.env.DB, product.id, "product"), imageId: newId }, 201);
  }
  await cleanupImages(c.env, [newId]);
  throw new HTTPException(409, { message: "The product kept changing while saving the mockup. Try again." });
});

// ---- State and export ----
// ---- Captions (Gemini) ----
// Writes captions for the ticked platforms from the look, its products and the writing guidelines.
// Nothing is saved: the post page fills its editors and the user reviews and saves. The result is
// checked with the save_drafts contract; one retry gets the failed checks, then any left are returned.
const captionRequest = z.object({
  lookId: z.string().max(100).default(""),
  productIds: z.array(z.string().min(1).max(100)).min(1, "Link products first: create the post from a look.").max(10),
  platforms: z.array(z.enum(platforms)).min(1, "Tick at least one platform.").max(platforms.length),
  title: z.string().max(250).default(""),
  aesthetic: z.string().max(40).nullable().default(null),
  series: z.string().max(40).nullable().default(null),
  guidance: z.string().max(1000).default(""),
});
const captionAnswer = z.object({
  title: z.string().max(250).default(""),
  headline: z.string().max(300).default(""),
  pinterestLink: z.string().max(2000).default(""),
  warnings: z.array(z.string().max(2000)).max(30).default([]),
  aesthetic: z.string().nullable().default(null),
  series: z.string().nullable().default(null),
  x: z.array(z.string().max(10000)).max(12).optional(),
  threads: z.array(z.string().max(10000)).max(12).optional(),
  facebook: z.array(z.string().max(10000)).max(12).optional(),
  pinterest: z.array(z.string().max(10000)).max(12).optional(),
  tiktok: z.array(z.string().max(10000)).max(12).optional(),
});
app.post("/api/captions", async (c) => {
  const req = captionRequest.parse(await c.req.json());
  const chosen = platforms.filter((p) => req.platforms.includes(p)) as Platform[];
  const look = req.lookId ? await get<Look>(c.env.DB, req.lookId, "look") : null;
  const products = await Promise.all([...new Set(req.productIds)].map((id) => get<Product>(c.env.DB, id, "product")));
  const brandNames = new Map<string, string>();
  for (const p of products)
    if (p.data.brandId && !brandNames.has(p.data.brandId))
      brandNames.set(p.data.brandId, (await getBrand(c.env.DB, p.data.brandId).catch(() => null))?.data.name ?? "");
  const affiliateUrls = products.map((p) => p.data.affiliateUrl).filter(Boolean);
  const subject = {
    look: look
      ? (({ imageId, generatedImages, ...rest }) => ({ id: look.id, ...rest }))(look.data as Look & Record<string, unknown>)
      : null,
    products: products.map((p) => {
      const { imageId, commission, card, images, sellerClaims, brandId, ...rest } = p.data as Product & Record<string, any>;
      return { id: p.id, ...rest, brand: brandNames.get(brandId) || null, sellerClaimsUnverified: sellerClaims };
    }),
    affiliateUrls,
    title: req.title,
    aesthetic: req.aesthetic,
    series: req.series,
    guidance: req.guidance,
  };
  const schema = captionSchema(chosen, aestheticKeys, seriesKeys);
  const config = { apiKey: c.env.GEMINI_API_KEY, model: c.env.GEMINI_TEXT_MODEL };
  await countGeneration(c.env);
  let answer = captionAnswer.parse(await generateJson(config, captionPrompt(subject, chosen), schema));
  let issues = writingContractIssues(answer, affiliateUrls, chosen);
  if (issues.length) {
    const retry = captionAnswer.safeParse(await generateJson(config, captionPrompt(subject, chosen, issues), schema).catch(() => null));
    if (retry.success) {
      const retryIssues = writingContractIssues(retry.data, affiliateUrls, chosen);
      if (retryIssues.length <= issues.length) [answer, issues] = [retry.data, retryIssues];
    }
  }
  const captions = Object.fromEntries(chosen.map((p) => [p, (answer[p] ?? []).map((s) => s.trim()).filter(Boolean)]));
  return c.json({
    title: answer.title.trim(),
    headline: chosen.includes("pinterest") ? answer.headline.trim().slice(0, 100) : "",
    pinterestLink: chosen.includes("pinterest") && affiliateUrls.includes(answer.pinterestLink) ? answer.pinterestLink : "",
    aesthetic: (aestheticKeys as string[]).includes(answer.aesthetic ?? "") ? answer.aesthetic : null,
    series: (seriesKeys as string[]).includes(answer.series ?? "") ? answer.series : null,
    warnings: answer.warnings.map((w) => w.trim()).filter(Boolean),
    captions,
    issues,
  });
});

// The whole workspace in one response. Only the MCP server reads it; the dashboard uses ./views.ts.
app.get("/api/state", async (c) => {
  const [brands, products, looks, posts] = await Promise.all([
    listBrands(c.env.DB),
    list<Product>(c.env.DB, "product"),
    list<Look>(c.env.DB, "look"),
    list<Post>(c.env.DB, "post"),
  ]);
  return c.json({ brands, products, looks, posts });
});
app.get("/api/export", async (c) => {
  const [brands, records] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM brands ORDER BY created_at").all(),
    c.env.DB.prepare("SELECT * FROM records ORDER BY created_at").all(),
  ]);
  c.header("Content-Disposition", 'attachment; filename="copytheirstyle-backup.json"');
  return c.json({ app: "copytheirstyle", schemaVersion: 3, exportedAt: now(), brands: brands.results, records: records.results });
});

// ---- Records ----
const schemas = { product: productSchema, look: lookSchema, post: postSchema };
async function validateLinks(env: StyleEnv, kind: Kind, data: any) {
  if (kind === "product") {
    if (data.brandId) await getBrand(env.DB, data.brandId);
    for (const img of data.images as ProductImage[]) await requireImage(env, img.imageId, "product photo");
    return requireImage(env, data.card?.imageId, "product card");
  }
  if (kind === "look") {
    await requireImage(env, data.imageId, "reference image");
    for (const piece of data.pieces as Look["pieces"]) if (piece.productId) await get(env.DB, piece.productId, "product");
    return;
  }
  const post = data as Post;
  for (const id of post.segmentImages) await requireImage(env, id, "segment image");
  for (const id of post.images) await requireImage(env, id, "post image");
  if (post.lookId) {
    const look = await get<Look>(env.DB, post.lookId, "look");
    if (post.status !== "draft" && !look.data.approved) fail("Approve the look before approving a post about it.");
  }
  const products = await Promise.all(post.productIds.map((id) => get<Product>(env.DB, id, "product")));
  if (post.status !== "draft" && products.some((p) => !p.data.confirmed))
    fail("Confirm every linked product before approving content.");
  const allowed = new Set(products.map((p) => p.data.affiliateUrl));
  const links = post.segments.flatMap(urlsIn);
  if (!linksInText(post.platform) && links.length) fail("Links in this platform's text are not clickable. Remove the URLs.");
  if (links.some((u) => !allowed.has(u)))
    fail(products.length ? "Use only the exact affiliate links of the linked products." : "A post without linked products cannot carry links.");
  if (post.linkUrl && !allowed.has(post.linkUrl)) fail("The pin link must be the affiliate link of a linked product.");
}
/** Approved posts that depend on a changed product or look go back to draft for another review. */
async function reopenPosts(env: StyleEnv, matches: (p: Post) => boolean, reason: string) {
  const affected = (await list<Post>(env.DB, "post")).filter((p) => p.data.status === "approved" && matches(p.data));
  if (affected.length)
    await env.DB.batch(
      affected.map((p) =>
        env.DB.prepare("UPDATE records SET data=?,version=version+1,updated_at=? WHERE id=? AND version=?").bind(
          JSON.stringify({ ...p.data, status: "draft", warnings: [...p.data.warnings, reason].slice(-30) }),
          now(),
          p.id,
          p.version,
        ),
      ),
    );
}
const changedBesides = (a: any, b: any, ignore: string[]) =>
  Object.keys(a).some((k) => !ignore.includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));

app.post("/api/records/:kind", async (c) => {
  const kind = c.req.param("kind") as Kind;
  if (!schemas[kind]) throw new HTTPException(404);
  let data: any = schemas[kind].parse(await c.req.json());
  if (kind === "product") data = normalizeProductImages(data);
  await validateLinks(c.env, kind, data);
  const id = crypto.randomUUID(), stamp = now();
  await c.env.DB.prepare("INSERT INTO records(id,kind,data,created_at,updated_at) VALUES(?,?,?,?,?)")
    .bind(id, kind, JSON.stringify(data), stamp, stamp)
    .run();
  return c.json(await get(c.env.DB, id, kind), 201);
});
app.put("/api/records/:kind/:id", async (c) => {
  const kind = c.req.param("kind") as Kind;
  if (!schemas[kind]) throw new HTTPException(404);
  const body = z.object({ version: z.number().int().positive(), data: z.unknown() }).parse(await c.req.json());
  const previous = await get<any>(c.env.DB, c.req.param("id"), kind);
  let data: any = schemas[kind].parse(body.data);
  if (kind === "product") data = normalizeProductImages(data);
  if (previous.version !== body.version) throw new HTTPException(409, { message: "This record changed. Reload before saving." });
  if (kind === "post") {
    if (previous.data.status === "published") fail("Published posts are read-only. Create a new draft for revisions.");
    if (previous.data.lookId !== data.lookId) fail("A post's look cannot be changed. Create a separate post.");
  }
  await validateLinks(c.env, kind, data);
  if (kind === "post" && data.status === "published" && previous.data.status !== "published") data.publishedAt = now();
  const result = await c.env.DB.prepare("UPDATE records SET data=?,version=version+1,updated_at=? WHERE id=? AND kind=? AND version=?")
    .bind(JSON.stringify(data), now(), previous.id, kind, body.version)
    .run();
  if (!result.meta.changes) throw new HTTPException(409, { message: "Record changed; reload before saving." });
  if (kind === "post")
    await cleanupImages(
      c.env,
      [...(previous.data.segmentImages ?? []), ...(previous.data.images ?? [])].filter(
        (id: string | null) => !data.segmentImages.includes(id) && !data.images.includes(id),
      ),
    );
  else if (kind === "look") {
    const kept = new Set(lookImageIds(data));
    await cleanupImages(c.env, lookImageIds(previous.data).filter((id) => !kept.has(id)));
  } else if (kind === "product") {
    const kept = new Set(productImageIds(data));
    await cleanupImages(c.env, productImageIds(previous.data).filter((id) => !kept.has(id)));
  } else await cleanupImages(c.env, previous.data.imageId !== data.imageId ? [previous.data.imageId] : []);
  // A photo-only change does not alter what an approved post says.
  // The card and short description appear only on the card image, never in post text; style tags are for filtering.
  if (kind === "product" && changedBesides(data, previous.data, ["imageId", "images", "card", "shortDescription", "description", "styleTags"]))
    await reopenPosts(c.env, (p) => p.productIds.includes(previous.id), "Linked product details changed. Review this draft again.");
  if (kind === "look" && changedBesides(data, previous.data, ["imageId", "generatedImages"]))
    await reopenPosts(c.env, (p) => p.lookId === previous.id, "The linked look changed. Review this draft again.");
  return c.json(await get(c.env.DB, previous.id, kind));
});
/** Delete one record with the traceability rules; returns its display name. */
async function deleteRecord(env: StyleEnv, kind: Kind, id: string): Promise<string> {
  const record = await get<any>(env.DB, id, kind);
  if (kind === "product") {
    const [looks, posts] = await Promise.all([list<Look>(env.DB, "look"), list<Post>(env.DB, "post")]);
    if (looks.some((l) => l.data.pieces.some((p) => p.productId === id)) || posts.some((p) => p.data.productIds.includes(id)))
      fail("This product is used by a look or post. Unlink it first, or keep it for traceability.");
  }
  if (kind === "look") {
    const posts = await list<Post>(env.DB, "post");
    if (posts.some((p) => p.data.lookId === id)) fail("This look has posts. Delete them first, or keep it for traceability.");
  }
  if (kind === "post" && record.data.status === "published") fail("Published posts cannot be deleted.");
  await env.DB.prepare("DELETE FROM records WHERE id=? AND kind=?").bind(id, kind).run();
  await cleanupImages(
    env,
    kind === "post"
      ? [...(record.data.segmentImages ?? []), ...(record.data.images ?? [])]
      : kind === "look"
        ? lookImageIds(record.data)
        : productImageIds(record.data),
  );
  return kind === "product" ? record.data.name : record.data.title;
}
app.delete("/api/records/:kind/:id", async (c) => {
  const kind = c.req.param("kind") as Kind, id = c.req.param("id");
  if (!schemas[kind]) throw new HTTPException(404);
  await deleteRecord(c.env, kind, id);
  return c.json({ ok: true });
});

// ---- Bulk delete ----
// Deletes many brands, products, looks and posts in one request. Posts go first, then looks,
// products and brands, so a look can be deleted together with its posts (and a brand with its
// products). Each item keeps the single-delete rules; refused items are reported, the rest deleted.
export const DELETE_KINDS = ["post", "look", "product", "brand"] as const;
export const MAX_BULK_DELETE = 100;
const bulkDeleteRequest = z.object({
  items: z
    .array(z.object({ kind: z.enum(DELETE_KINDS), id: z.string().min(1).max(100) }))
    .min(1, "Choose at least one item to delete.")
    .max(MAX_BULK_DELETE, `Delete at most ${MAX_BULK_DELETE} items at a time.`),
});
app.post("/api/delete", async (c) => {
  const { items } = bulkDeleteRequest.parse(await c.req.json());
  const unique = [...new Map(items.map((i) => [i.kind + ":" + i.id, i])).values()].sort(
    (a, b) => DELETE_KINDS.indexOf(a.kind) - DELETE_KINDS.indexOf(b.kind),
  );
  const deleted: { kind: string; id: string; name: string }[] = [];
  const refused: { kind: string; id: string; name: string; reason: string }[] = [];
  for (const item of unique) {
    try {
      const name = item.kind === "brand" ? await deleteBrand(c.env, item.id, cleanupImages) : await deleteRecord(c.env, item.kind, item.id);
      deleted.push({ ...item, name });
    } catch (e) {
      if (!(e instanceof HTTPException)) throw e;
      const found: any =
        item.kind === "brand" ? await getBrand(c.env.DB, item.id).catch(() => null) : await get<any>(c.env.DB, item.id, item.kind).catch(() => null);
      const name: string = found?.data.title ?? found?.data.name ?? "";
      refused.push({ ...item, name, reason: e.status === 404 ? "Not found (already deleted?)" : e.message });
    }
  }
  return c.json({ deleted, refused });
});

registerDraftRoutes(app);
registerViewRoutes(app);
registerBrandRoutes(app, { requireImage, cleanupImages, reopenPosts });
app.all("/api/*", (c) => c.json({ error: "Endpoint not found" }, 404));
registerMcp(app);
app.all("*", (c) => c.json({ error: "Not found" }, 404));
export default app;
export type StyleApp = typeof app;
