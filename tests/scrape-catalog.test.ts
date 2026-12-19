import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error plain .mjs script without type declarations
import * as scraper from "../scripts/scrape-catalog.mjs";

const {
  BRANDS,
  inditexPrice,
  harvestImageUrls,
  parseRobots,
  normalizeShopify,
  normalizeZara,
  normalizeInditex,
  typesOf,
  pickTypeCategories,
  candidateIds,
  shopifyType,
  coverageLines,
} = scraper;

test("menu and product names map to one clothing type", () => {
  const cases: Record<string, string[]> = {
    "T-SHIRTS": ["t-shirts"],
    "POLO SHIRTS": ["t-shirts"],
    "SHIRTS": ["shirts"],
    "Shirts | Blouses": ["shirts"],
    "OVERSHIRTS": ["shirts"],
    "SWEATSHIRTS | HOODIES": ["sweatshirts"],
    "Tops | Bodysuits": ["tops"],
    "JUMPERS | CARDIGANS": ["knitwear"],
    "COATS | PUFFERS": ["jackets"],
    "JACKETS | BLAZERS": ["jackets"],
    "Jeans": ["jeans"],
    "TROUSERS": ["trousers"],
    "Skirts": ["skirts"],
    "Dresses and Jumpsuits": ["dresses"],
    "SHOES": ["shoes"],
    "Bags and purses": ["bags"],
    "ACCESSORIES | JEWELLERY": ["accessories"],
    "Short Sleeves": [],
    "Bootcut | Flare": [],
    "Capris and shorts": ["shorts"],
    "SWEATSHIRTS | JOGGERS": ["sweatshirts", "trousers"],
    "Erigo Progressive Tee The Flag White - Kaos Unisex": ["t-shirts"],
  };
  for (const [name, want] of Object.entries(cases)) assert.deepEqual(typesOf(name), want, name);
});

// Shapes and names copied from the stores' menus (Zara uses redirectCategoryId, Inditex viewCategoryId).
const zaraWoman = {
  id: 1, name: "WOMAN",
  subcategories: [
    { id: 2, name: "NEW COLLECTION", subcategories: [
      { id: 3, name: "COLLECTION", subcategories: [
        { id: 10, name: "T-SHIRTS", redirectCategoryId: 11 },
        { id: 12, name: "JEANS", redirectCategoryId: 13 },
        { id: 14, name: "SWEATSHIRTS | JOGGERS", redirectCategoryId: 15 },
        { id: 16, name: "SHOES | BAGS", subcategories: [
          { id: 17, name: "SHOES", redirectCategoryId: 18 },
          { id: 19, name: "BAGS", redirectCategoryId: 20 },
          { id: 27, name: "ACCESSORIES | JEWELLERY", redirectCategoryId: 28 }, // a section heading does not restrict
        ] },
        { id: 21, name: "PERFUMES", redirectCategoryId: 22 },
        { id: 23, name: "COATS", redirectCategoryId: 24, subcategories: [
          { id: 25, name: "SHORTS", redirectCategoryId: 26 }, // short coats, not shorts
        ] },
      ] },
    ] },
    { id: 30, name: "SALE", subcategories: [
      { id: 35, name: "", subcategories: [ // Zara nests sale pages under an unnamed group
        { id: 31, name: "T-SHIRTS", redirectCategoryId: 32 },
        { id: 33, name: "SHORTS | BERMUDAS", redirectCategoryId: 34 },
      ] },
    ] },
  ],
};

test("Zara-style menu: one entry per type, sale only for types the main menu lacks", () => {
  const picks = pickTypeCategories(zaraWoman);
  const byType = Object.fromEntries(picks.map((p: any) => [p.type, p]));
  assert.deepEqual(Object.keys(byType).sort(), ["accessories", "bags", "jackets", "jeans", "shoes", "shorts", "sweatshirts", "t-shirts"]);
  assert.equal(byType["t-shirts"].ids[0], 11, "main menu T-SHIRTS, not the sale one");
  assert.equal(byType["t-shirts"].path, "WOMAN / NEW COLLECTION / COLLECTION / T-SHIRTS");
  assert.equal(byType["shoes"].ids[0], 18, "SHOES | BAGS is split into its children");
  assert.equal(byType["bags"].ids[0], 20);
  assert.equal(byType["sweatshirts"].ids[0], 15, "a two-type entry is used when nothing plainer exists");
  assert.equal(byType["shorts"].ids[0], 34, "shorts come from SALE, the only place they appear");
});

test("Inditex-style menu: shallowest entry wins, party and collab pages are skipped", () => {
  const pb = {
    id: 1, name: "WOMAN",
    subcategories: [
      { id: 2, name: "COLLECTION", subcategories: [
        { id: 3, name: "Party", viewCategoryId: 4, subcategories: [
          { id: 4, name: "See all" },
          { id: 5, name: "Tops | Bodysuits" },
        ] },
        { id: 6, name: "Jeans", viewCategoryId: 7, subcategories: [{ id: 7, name: "See all" }, { id: 8, name: "Baggy" }] },
        { id: 9, name: "Tops | Bodysuits", viewCategoryId: 10, subcategories: [{ id: 10, name: "See all" }] },
        { id: 11, name: "Collaborations", subcategories: [{ id: 12, name: "Dresses" }] },
      ] },
    ],
  };
  const byType = Object.fromEntries(pickTypeCategories(pb).map((p: any) => [p.type, p]));
  assert.deepEqual(Object.keys(byType).sort(), ["jeans", "tops"]);
  assert.equal(byType.tops.ids[0], 10);
  assert.equal(byType.jeans.ids[0], 7);
});

test("an entry without a see-all page falls back to its own id, then its sub-pages", () => {
  // Bershka: "Jeans" has style pages but no "See all"; Stradivarius: "Shoes / Shop by product / All".
  assert.deepEqual(candidateIds({ id: 1, name: "Jeans", subcategories: [{ id: 2, name: "Baggy" }, { id: 3, name: "Straight" }] }), [1, 2, 3]);
  assert.deepEqual(
    candidateIds({ id: 1, name: "Shoes", subcategories: [{ id: 2, name: "Shop by product", subcategories: [{ id: 3, name: "All", viewCategoryId: 4 }, { id: 5, name: "Party", viewCategoryId: 6 }] }] }),
    [1, 4, 2], // the "All" page comes before the bare "Shop by product" heading
  );
});

test("Shopify type comes from product type, then title, then tags", () => {
  assert.equal(shopifyType({ product_type: "Kemeja", title: "Tee" }), "shirts");
  assert.equal(shopifyType({ product_type: "", title: "Layla Abaya | Black" }), "dresses");
  assert.equal(shopifyType({ product_type: "", title: "Yura", tags: ["shawl", "new"] }), "accessories");
  assert.equal(shopifyType({ product_type: "Gift card", title: "Voucher", tags: [] }), null);
});

test("another colour of the same item merges into the first", () => {
  const first = { colors: ["Black"], images: ["https://x/a.jpg"] };
  scraper.mergeColour(first, { colors: ["Ecru", "Black"], images: ["https://x/b.jpg", "https://x/a.jpg"] });
  assert.deepEqual(first, { colors: ["Black", "Ecru"], images: ["https://x/a.jpg", "https://x/b.jpg"] });
});

test("coverage lines list found types and the ones missing", () => {
  const lines = coverageLines([
    { gender: "women", type: "jeans", path: "x", count: 10 },
    { gender: "women", type: "skirts", path: "x", count: 0 },
  ]);
  assert.match(lines[0], /^ {2}women: jeans 10\n {4}missing: t-shirts, .*skirts/);
});

test("Inditex prices are hundredths of a rupiah", () => {
  assert.equal(inditexPrice("64990000"), 649900);
  assert.equal(inditexPrice(160930000), 1609300);
  assert.equal(inditexPrice(undefined), null);
  assert.equal(inditexPrice("0"), null);
});

test("image harvest finds nested image URLs once and fills {width}", () => {
  const urls = harvestImageUrls({
    a: "https://cdn.example.com/x.jpg?ts=1",
    b: [{ c: "https://cdn.example.com/x.jpg?ts=1" }, { d: "https://cdn.example.com/y.png" }],
    e: "https://static.example.net/z.jpg?w={width}",
    f: "not a url",
    g: "https://example.com/page.html",
  });
  assert.deepEqual(urls, [
    "https://cdn.example.com/x.jpg?ts=1",
    "https://cdn.example.com/y.png",
    "https://static.example.net/z.jpg?w=1024",
  ]);
});

test("robots.txt: only user-agent * rules apply, longest match wins", () => {
  const allowed = parseRobots(
    [
      "User-agent: Googlebot",
      "Disallow: /",
      "",
      "User-agent: *",
      "Disallow: /checkout",
      "Disallow: /*?q=",
      "Allow: /checkout/help",
    ].join("\n"),
  );
  assert.equal(allowed("/products.json?limit=1"), true);
  assert.equal(allowed("/checkout/pay"), false);
  assert.equal(allowed("/checkout/help/faq"), true);
  assert.equal(allowed("/search?q=shirt"), false);
});

test("Shopify product: lowest variant price, sale price only when higher", () => {
  const p = normalizeShopify("erigo", BRANDS.erigo, {
    id: 1,
    title: "Tee",
    handle: "tee",
    product_type: "T-Shirt",
    tags: "new, tee",
    variants: [
      { price: "199000.00", compare_at_price: "249000.00" },
      { price: "189000.00", compare_at_price: null },
    ],
    images: [{ src: "https://cdn.shopify.com/a.jpg" }],
  });
  assert.equal(p.price, 189000);
  assert.equal(p.originalPrice, 249000);
  assert.deepEqual(p.tags, ["new", "tee"]);
  assert.equal(p.url, "https://erigostore.co.id/products/tee");
  assert.deepEqual(p.images, ["https://cdn.shopify.com/a.jpg"]);
});

test("Zara product: price, colours, link and images from xmedia", () => {
  const p = normalizeZara(
    BRANDS.zara,
    {
      id: 592972084,
      name: "CROPPED FIT DOUBLE-BREASTED COAT",
      price: 160930000,
      seo: { keyword: "cropped-coat", seoProductId: "123" },
      detail: {
        colors: [
          {
            name: "Black",
            xmedia: [
              { url: "https://static.zara.net/v/master.m3u8?ts=1" },
              { url: "https://static.zara.net/a.jpg?w={width}" },
            ],
          },
          { name: "Ecru", xmedia: [{ path: "2026/I/0/1/p/1/400", name: "1_1", timestamp: "9" }] },
        ],
      },
    },
    "MAN / NEW COLLECTION",
  );
  assert.equal(p.price, 1609300);
  assert.equal(p.originalPrice, null);
  assert.deepEqual(p.colors, ["Black", "Ecru"]);
  assert.equal(p.url, "https://www.zara.com/id/en/cropped-coat-p123.html");
  assert.deepEqual(p.images, [
    "https://static.zara.net/a.jpg?w=1024",
    "https://static.zara.net/photos//2026/I/0/1/p/1/400/w/1024/1_1.jpg?ts=9",
  ]);
});

test("Inditex product: price from first size of first colour", () => {
  const p = normalizeInditex(
    "pullandbear",
    BRANDS.pullandbear,
    {
      id: 7,
      name: "Smiley graphic T-shirt",
      bundleProductSummaries: [
        {
          productUrl: "smiley-tee-l07.html",
          detail: { colors: [{ name: "White", sizes: [{ price: "64990000", oldPrice: "79990000" }] }] },
        },
      ],
      image: "https://static.pullandbear.net/photo.jpg",
    },
    "MAN / T-shirts",
  );
  assert.equal(p.price, 649900);
  assert.equal(p.originalPrice, 799900);
  assert.equal(p.url, "https://www.pullandbear.com/id/en/smiley-tee-l07.html");
  assert.deepEqual(p.images, ["https://static.pullandbear.net/photo.jpg"]);
});
