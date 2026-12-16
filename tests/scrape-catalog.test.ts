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
} = scraper;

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
