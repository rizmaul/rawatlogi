// Brand routes. Brands are their own table; products link one by brandId (see migration 0004).
import type { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { brandSchema, type Brand, type Post, type Product } from "../../shared/copytheirstyle/model";
import { BRAND_COLUMNS, brandValues, fail, getBrand, list, listBrands, now, type StyleEnv } from "./db";

type Helpers = {
  requireImage: (env: StyleEnv, id: string | null | undefined, what: string) => Promise<void>;
  cleanupImages: (env: StyleEnv, ids: (string | null | undefined)[]) => Promise<void>;
  reopenPosts: (env: StyleEnv, matches: (p: Post) => boolean, reason: string) => Promise<void>;
};

const duplicate = (e: unknown) => /UNIQUE constraint failed/i.test(String((e as Error)?.message ?? e));
const taken = (name: string) => new HTTPException(409, { message: `A brand named "${name}" already exists.` });
const productsOf = async (env: StyleEnv, brandId: string) =>
  (await list<Product>(env.DB, "product")).filter((p) => p.data.brandId === brandId);

/** Delete a brand; refused while products link it. Returns the deleted brand's name. */
export async function deleteBrand(env: StyleEnv, id: string, cleanupImages: Helpers["cleanupImages"]) {
  const brand = await getBrand(env.DB, id);
  const used = await productsOf(env, brand.id);
  if (used.length)
    fail(`This brand has ${used.length} product${used.length === 1 ? "" : "s"}. Move ${used.length === 1 ? "it" : "them"} to another brand first, or keep the brand.`);
  await env.DB.prepare("DELETE FROM brands WHERE id=?").bind(brand.id).run();
  await cleanupImages(env, [brand.data.logoImageId]);
  return brand.data.name;
}

export function registerBrandRoutes(app: Hono<{ Bindings: StyleEnv }>, h: Helpers) {
  app.get("/api/brands", async (c) => c.json(await listBrands(c.env.DB)));
  app.get("/api/brands/:id", async (c) => c.json(await getBrand(c.env.DB, c.req.param("id"))));

  app.post("/api/brands", async (c) => {
    const data = brandSchema.parse(await c.req.json());
    await h.requireImage(c.env, data.logoImageId, "brand logo");
    const id = crypto.randomUUID(), stamp = now();
    try {
      await c.env.DB.prepare(`INSERT INTO brands(id,${BRAND_COLUMNS},created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(id, ...brandValues(data), stamp, stamp)
        .run();
    } catch (e) {
      if (duplicate(e)) throw taken(data.name);
      throw e;
    }
    return c.json(await getBrand(c.env.DB, id), 201);
  });

  app.put("/api/brands/:id", async (c) => {
    const body = z.object({ version: z.number().int().positive(), data: z.unknown() }).parse(await c.req.json());
    const previous = await getBrand(c.env.DB, c.req.param("id"));
    const data: Brand = brandSchema.parse(body.data);
    if (previous.version !== body.version) throw new HTTPException(409, { message: "This brand changed. Reload before saving." });
    await h.requireImage(c.env, data.logoImageId, "brand logo");
    const sets = BRAND_COLUMNS.split(",").map((col) => col + "=?").join(",");
    let result;
    try {
      result = await c.env.DB.prepare(`UPDATE brands SET ${sets},version=version+1,updated_at=? WHERE id=? AND version=?`)
        .bind(...brandValues(data), now(), previous.id, body.version)
        .run();
    } catch (e) {
      if (duplicate(e)) throw taken(data.name);
      throw e;
    }
    if (!result.meta.changes) throw new HTTPException(409, { message: "Brand changed; reload before saving." });
    if (previous.data.logoImageId !== data.logoImageId) await h.cleanupImages(c.env, [previous.data.logoImageId]);
    // Posts may name the brand: a rename sends approved posts about its products back to draft.
    if (previous.data.name !== data.name) {
      const ids = new Set((await productsOf(c.env, previous.id)).map((p) => p.id));
      if (ids.size)
        await h.reopenPosts(c.env, (p) => p.productIds.some((id) => ids.has(id)), `The brand was renamed to "${data.name}". Review this draft again.`);
    }
    return c.json(await getBrand(c.env.DB, previous.id));
  });

  app.delete("/api/brands/:id", async (c) => {
    await deleteBrand(c.env, c.req.param("id"), h.cleanupImages);
    return c.json({ ok: true });
  });
}
