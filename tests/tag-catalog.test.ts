import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error plain .mjs script without type declarations
import * as scraper from "../scripts/scrape-catalog.mjs";
// @ts-expect-error plain .mjs script without type declarations
import * as tagger from "../scripts/tag-catalog.mjs";

const { stripHtml, materialText, careText, fitOf, storeFacts, zaraPageFacts, normalizeInditex, normalizeShopify } = scraper;
const { TagSchema, reconcile, cacheKey, productText, mediaTypeOf, ROLE_OF_TYPE, PROMPT_VERSION } = tagger;

test("stripHtml drops tags, entities and model-height lines", () => {
  assert.equal(stripHtml("<p>Soft &amp; light</p><p>Model height: 177 cm</p><ul><li>Cotton</li></ul>"), "Soft & light\nCotton");
  assert.equal(stripHtml(""), null);
  assert.equal(stripHtml("x".repeat(3000))!.length, 2000);
});

test("materialText reads Inditex lists and detailed parts, skipping 0% and repeats", () => {
  assert.equal(
    materialText([{ part: "1", composition: [{ name: "cotton", percentage: "95" }, { name: "elastane", percentage: "5" }, { name: "wool", percentage: "0" }] }]),
    "95% cotton, 5% elastane",
  );
  assert.equal(
    materialText({
      parts: [
        { description: "OUTER SHELL", areas: [
          { description: "MAIN FABRIC", components: [{ material: "cotton", percentage: "75%" }, { material: "polyester", percentage: "25%" }] },
          { description: "SECONDARY FABRIC", components: [{ material: "cotton", percentage: "96%" }] },
        ], components: [] },
        { description: "LINING", areas: [], components: [{ material: "polyester", percentage: "100%" }] },
      ],
    }),
    "75% cotton, 25% polyester; secondary fabric: 96% cotton; lining: 100% polyester",
  );
  assert.equal(materialText(undefined), null);
});

test("careText and fitOf", () => {
  assert.equal(careText([{ description: "Machine wash 30º" }, { description: "Do not bleach" }]), "Machine wash 30º; Do not bleach");
  assert.equal(careText(null), null);
  assert.equal(fitOf("Oversize raglan T-shirt"), "oversized");
  assert.equal(fitOf("Jeans", "Wide-leg jeans with a high waist."), "wide-leg");
  assert.equal(fitOf("Flannel check shirt", "Long sleeve shirt."), null);
});

test("Inditex products keep the store's facts", () => {
  const p = normalizeInditex("pullandbear", { name: "Pull&Bear", origin: "https://x", locale: "/id/en" }, {
    id: 1,
    name: "Oversized hoodie",
    bundleProductSummaries: [{ detail: {
      longDescription: "Oversize hoodie with a pouch pocket.",
      composition: [{ part: "1", composition: [{ name: "cotton", percentage: "100" }] }],
      care: [{ description: "Machine wash" }],
      familyInfo: { familyName: "PLUSH" },
      subfamilyInfo: { subFamilyName: "SWEATSHIRT" },
      colors: [{ name: "Grey", sizes: [{ name: "S" }, { name: "M" }] }],
    } }],
  }, null);
  assert.equal(p.description, "Oversize hoodie with a pouch pocket.");
  assert.equal(p.material, "100% cotton");
  assert.equal(p.care, "Machine wash");
  assert.deepEqual(p.sizes, ["S", "M"]);
  assert.equal(p.fit, "oversized");
  assert.equal(p.family, "PLUSH / SWEATSHIRT");
});

test("Zara product page and Shopify facts", () => {
  const z = zaraPageFacts({ product: { detail: {
    detailedComposition: { parts: [{ description: "OUTER SHELL", areas: [], components: [{ material: "cotton", percentage: "100%" }] }] },
    colors: [{ description: "Model height: 173 cm\nFitted T-shirt.", sizes: [{ name: "S" }] }],
  } } }, "TEE");
  assert.deepEqual([z.description, z.material, z.fit, z.sizes], ["Fitted T-shirt.", "100% cotton", "fitted", ["S"]]);
  const s = normalizeShopify("erigo", { name: "Erigo", origin: "https://e" }, {
    id: 9, title: "Relaxed Tee", handle: "t", body_html: "<p>Heavy cotton</p>", options: [{ name: "Size", values: ["M", "L"] }], variants: [],
  });
  assert.deepEqual([s.description, s.sizes, s.fit], ["Heavy cotton", ["M", "L"], "relaxed"]);
  assert.equal(storeFacts({ name: "x" }).material, null);
});

const good = {
  role: "top", colorFamily: "neutral", primaryColor: "beige", pattern: "solid", formality: 2,
  aesthetics: ["casual"], silhouette: "regular", season: "warm", occasions: ["weekend"],
  feel: "Easy everyday tee.", confidence: "high",
};

test("tag schema accepts the fixed values and rejects others", () => {
  assert.ok(TagSchema.safeParse(good).success);
  assert.equal(TagSchema.safeParse({ ...good, aesthetics: ["goth"] }).success, false);
  assert.equal(TagSchema.safeParse({ ...good, formality: 7 }).success, false);
  assert.equal(TagSchema.safeParse({ ...good, occasions: [] }).success, false);
});

test("store fit wins over the model, and role mismatches are flagged", () => {
  const r = reconcile({ fit: "oversized", type: "t-shirts" }, good);
  assert.equal(r.tags.silhouette, "oversized");
  assert.match(r.flags[0], /store/);
  const m = reconcile({ type: "jeans" }, { ...good, confidence: "low" });
  assert.deepEqual(m.flags, ["role top but scraper type jeans", "low confidence"]);
  assert.deepEqual(reconcile({ type: "knitwear" }, { ...good, role: "outer" }).flags, []);
  for (const t of Object.keys(scraper.TYPES.reduce((o: any, t: any) => ({ ...o, [t.key]: 1 }), {}))) assert.ok(ROLE_OF_TYPE[t], t);
});

test("cache key changes with the photo and the prompt version", () => {
  const a = cacheKey({ id: "1", images: ["u1"] });
  assert.equal(a, `1|u1|v${PROMPT_VERSION}`);
  assert.notEqual(a, cacheKey({ id: "1", images: ["u2"] }));
});

test("productText and image sniffing", () => {
  const t = productText({ name: "Tee", brand: "Zara", fit: "slim", colors: ["Black"], description: "d" });
  assert.match(t, /Fit \(store\): slim/);
  assert.doesNotMatch(t, /Material/);
  assert.equal(mediaTypeOf(Buffer.from([0xff, 0xd8, 0xff])), "image/jpeg");
  assert.equal(mediaTypeOf(Buffer.from("RIFF0000WEBP")), "image/webp");
  assert.equal(mediaTypeOf(Buffer.from("<html>")), null);
});

test("style filters match tags, and untagged products only match an empty filter", async () => {
  const { matchesStyle, styleTagsSchema } = await import("../shared/copytheirstyle/styleTags");
  const t = styleTagsSchema.parse({ ...good, aesthetics: ["casual", "minimalist"], season: "all", formality: 3 });
  assert.equal(matchesStyle(t, {}), true);
  assert.equal(matchesStyle(t, { aesthetic: "minimalist", season: "cool", formalityMin: 2, formalityMax: 3 }), true);
  assert.equal(matchesStyle(t, { formalityMin: 4 }), false);
  assert.equal(matchesStyle(t, { occasion: "party" }), false);
  assert.equal(matchesStyle(t, { flagged: true }), false);
  assert.equal(matchesStyle(null, {}), true);
  assert.equal(matchesStyle(null, { role: "top" }), false);
});
