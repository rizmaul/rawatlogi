// The dashboard's per-page read endpoints: tables page and filter in SQL, details return one record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { json, setup } from "./site";

const base = "/api/copytheirstyle";
const A = "https://s.shopee.co.id/a1";
const B = "https://vt.tokopedia.com/b2";

test("tables, details, summary, calendar and options", async () => {
  const { mf, send } = await setup();
  const get = (path: string) => json(send(base + path, undefined, "GET"));
  try {
    const brand = await json(send(base + "/brands", { name: "Cotton Ink", origin: "local" }));
    const product = async (name: string, url: string, over: Record<string, unknown> = {}) =>
      (await json(send(base + "/records/product", { name, category: "Tops", affiliateUrl: url, confirmed: true, price: 150000, ...over }))).id as string;
    const a = await product("Rajut Krem", A, { brandId: brand.id, colors: "cream" });
    const b = await product("Celana Kulot", B, { category: "Bottoms", price: 99000 });
    for (let i = 0; i < 20; i++) await product("Kaos Basic " + i, A, { brandId: brand.id, marketplace: "tokopedia" });
    const look = await json(
      send(base + "/records/look", {
        title: "Airport look",
        inspiration: "Street style",
        description: "Rajut krem dan kulot.",
        pieces: [
          { piece: "Atasan rajut krem", productId: a, match: "similar" },
          { piece: "Kulot", productId: b, match: "similar" },
        ],
        approved: true,
      }),
    );
    const post = await json(
      send(base + "/records/post", {
        lookId: look.id,
        productIds: [a, b],
        title: "Bandara",
        platform: "x",
        segments: [`Mirip banget. Link afiliasi: ${A}`],
        scheduledAt: "2026-12-31T03:00:00.000Z",
      }),
    );

    // Products table: paging, search, filters, look counts.
    const all = await get("/tables/products?pageSize=10");
    assert.equal(all.total, 22);
    assert.equal(all.all, 22);
    assert.equal(all.items.length, 10);
    assert.equal(all.hasTags, false);
    const page3 = await get("/tables/products?pageSize=10&page=3");
    assert.equal(page3.items.length, 2);
    const krem = await get("/tables/products?q=" + encodeURIComponent("cotton CREAM"));
    assert.deepEqual(krem.items.map((p: any) => p.id), [a]);
    assert.equal(krem.items[0].brandName, "Cotton Ink");
    assert.equal(krem.items[0].looks, 1);
    assert.equal("description" in krem.items[0], false);
    assert.equal((await get("/tables/products?category=Bottoms")).total, 1);
    assert.equal((await get("/tables/products?brand=none")).items[0].id, b);
    assert.equal((await get("/tables/products?brand=" + brand.id)).total, 21);
    assert.equal((await get("/tables/products?q=tokopedia")).total, 20);
    assert.equal((await get("/tables/products?tagged=yes")).total, 0);
    assert.equal((await get("/tables/products?role=top")).total, 0);

    // Brands table with usage.
    const brands = await get("/tables/brands");
    assert.equal(brands.items[0].products, 21);
    assert.equal(brands.items[0].looks, 1);
    assert.equal(brands.items[0].minPrice, 150000);
    assert.equal(brands.unbranded, 1);
    assert.equal((await get("/tables/brands?origin=international")).total, 0);

    // Looks and posts tables.
    const looks = await get("/tables/looks?q=kulot");
    assert.equal(looks.items[0].linked, 2);
    assert.equal((await get("/tables/looks?q=nothing-like-this")).total, 0);
    const posts = await get("/tables/posts?q=celana&platform=x");
    assert.equal(posts.items[0].subject, "Airport look");
    assert.equal((await get("/tables/posts?status=published")).total, 0);

    // Details.
    const pd = await get("/details/products/" + a);
    assert.equal(pd.product.id, a);
    assert.deepEqual(pd.looks.map((l: any) => l.piece), ["Atasan rajut krem"]);
    const bd = await get("/details/brands/" + brand.id);
    assert.equal(bd.products, 21);
    assert.deepEqual(bd.looks[0].pieces, ["Atasan rajut krem"]);
    const ld = await get("/details/looks/" + look.id);
    assert.deepEqual(ld.products.map((p: any) => p.id), [a, b]);
    assert.equal(ld.posts[0].id, post.id);
    const od = await get("/details/posts/" + post.id);
    assert.equal(od.look.id, look.id);
    assert.equal(od.products.length, 2);
    const fresh = await get("/details/posts/new?look=" + look.id);
    assert.equal(fresh.post, null);
    assert.equal(fresh.products.length, 2);
    assert.equal((await send(base + "/details/posts/nope", undefined, "GET")).status, 404);

    // Summary, calendar, options, missing cards.
    const summary = await get("/summary");
    assert.deepEqual(summary.counts, { products: 22, looks: 1, brands: 1, posts: 1, drafts: 1, approved: 0, scheduled: 1 });
    assert.equal(summary.upcoming[0].id, post.id);
    assert.equal(summary.recentLooks[0].id, look.id);
    assert.equal((await get("/summary?from=2027-01-01T00:00:00.000Z")).upcoming.length, 0);
    assert.equal((await get("/calendar?month=2026-12")).posts[0].id, post.id);
    assert.equal((await get("/calendar?month=2027-01")).posts.length, 0);
    assert.equal((await send(base + "/calendar?month=bad", undefined, "GET")).status, 400);
    const options = await get("/options/products?q=kaos");
    assert.equal(options.length, 20);
    assert.deepEqual(Object.keys(options[0]).sort(), ["brandName", "id", "imageId", "name", "price", "variant"]);
    assert.deepEqual(await get("/product-cards/missing"), []);
  } finally {
    await mf.dispose();
  }
});
