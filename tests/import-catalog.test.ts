import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error plain .mjs script without type declarations
import * as importer from "../scripts/import-catalog.mjs";
// @ts-expect-error plain .mjs script without type declarations
import { TYPES } from "../scripts/scrape-catalog.mjs";
import { productSchema, categories } from "../shared/copytheirstyle/model";

const { productFields, changedFields, isImage, CATEGORY_OF_TYPE, BRAND_FACTS, cardLine, styleTagsOf } = importer;

const scraped = {
  brand: "Zara",
  brandKey: "zara",
  id: "1",
  name: "LONG SLEEVE BODYSUIT",
  category: "WOMAN / NEW COLLECTION / COLLECTION / TOPS | BODIES",
  type: "tops",
  typeLabel: "Tops & bodysuits",
  gender: "women",
  price: 275900,
  originalPrice: 459900,
  colors: ["Black", "Ecru"],
  url: "https://www.zara.com/id/en/long-sleeve-bodysuit-p1.html",
  images: ["https://static.zara.net/a.jpg"],
  scrapedAt: "2026-12-17T00:00:00.000Z",
};

test("every scraper clothing type maps to a Copy Their Style category", () => {
  for (const t of TYPES) assert.ok((categories as readonly string[]).includes(CATEGORY_OF_TYPE[t.key]), t.key);
});

test("every scraper brand has import facts", async () => {
  // @ts-expect-error plain .mjs script without type declarations
  const { BRANDS } = await import("../scripts/scrape-catalog.mjs");
  assert.deepEqual(Object.keys(BRAND_FACTS).sort(), Object.keys(BRANDS).sort());
});

test("a scraped product becomes a valid Copy Their Style product", () => {
  const fields = productFields(scraped);
  const parsed = productSchema.parse({ ...fields, brandId: "b1" });
  assert.equal(parsed.category, "Tops");
  assert.equal(parsed.marketplace, "other");
  assert.equal(parsed.affiliateUrl, scraped.url);
  assert.equal(parsed.listingUrl, scraped.url);
  assert.equal(parsed.colors, "Black, Ecru");
  assert.equal(parsed.price, 275900);
  assert.equal(parsed.confirmed, false);
  assert.match(parsed.notes, /not an affiliate link/);
  assert.match(parsed.notes, /Type: Tops & bodysuits, for women/);
  assert.match(parsed.notes, /On sale: Rp275\.900, was Rp459\.900\./);
});

test("unknown types and long names stay valid", () => {
  const fields = productFields({ ...scraped, type: null, typeLabel: null, gender: null, name: "x".repeat(300), originalPrice: null });
  assert.equal(fields.category, "Other");
  assert.equal(fields.name.length, 180);
  assert.doesNotThrow(() => productSchema.parse(fields));
});

test("re-import changes nothing for an unchanged product and keeps the user's own notes", () => {
  const fields = productFields(scraped);
  assert.deepEqual(changedFields({ ...fields }, fields), {});
  const withOwn = { ...fields, notes: fields.notes + "\nMy note: great for office looks" };
  assert.deepEqual(changedFields(withOwn, fields), {});
  const repriced = productFields({ ...scraped, price: 199900 });
  const changes = changedFields(withOwn, repriced);
  assert.equal(changes.price, 199900);
  assert.match(changes.notes, /Rp199\.900/);
  assert.match(changes.notes, /My note: great for office looks$/);
  assert.equal(changes.name, undefined);
});

test("image check accepts JPEG, PNG and WebP only", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")]);
  const playlist = Buffer.from("#EXTM3U\n#EXT-X-VERSION:7\n");
  assert.equal(isImage(jpeg), true);
  assert.equal(isImage(png), true);
  assert.equal(isImage(webp), true);
  assert.equal(isImage(playlist), false);
});

const tagEntry = {
  model: "gemini-3.5-flash-lite",
  tags: {
    role: "top", colorFamily: "black", primaryColor: "black", pattern: "solid", formality: 3,
    aesthetics: ["minimalist", "office"], silhouette: "fitted", season: "all", occasions: ["office", "date"],
    feel: "A sleek bodysuit for tucked-in looks.", confidence: "high",
  },
  flags: ["low confidence"],
};
const withFacts = {
  ...scraped,
  description: "Long sleeve bodysuit with a round neck. Snap button fastening.",
  material: "92% polyamide, 8% elastane",
  sizes: ["XS", "S", "M"],
  fit: "fitted",
  care: "Machine wash 30º",
  family: "BODY / BODY",
};

test("store facts and style tags go to their own fields", () => {
  const f = productFields(withFacts, tagEntry);
  const parsed = productSchema.parse({ ...f, brandId: "b1" });
  assert.equal(parsed.description, withFacts.description);
  assert.equal(parsed.material, "92% polyamide, 8% elastane");
  assert.equal(parsed.sizes, "XS, S, M");
  assert.equal(parsed.shortDescription, "Long sleeve bodysuit with a round neck.");
  assert.match(parsed.notes, /^Fit \(store\): fitted$/m);
  assert.match(parsed.notes, /^Care: Machine wash 30º$/m);
  assert.doesNotMatch(parsed.notes, /Style tags/);
  assert.equal(parsed.styleTags?.source, "ai-photo");
  assert.equal(parsed.styleTags?.model, "gemini-3.5-flash-lite");
  assert.deepEqual(parsed.styleTags?.aesthetics, ["minimalist", "office"]);
  assert.deepEqual(parsed.styleTags?.flags, ["low confidence"]);
  assert.equal(styleTagsOf(null), null);
  assert.equal(productFields(scraped).styleTags, null);
});

test("AI tags refresh on re-import, hand-set tags stay, and old tag lines leave the notes", () => {
  const fields = productFields(withFacts, tagEntry);
  const oldNotes = productFields(scraped).notes + "\nStyle tags (AI from photo, x): top\nFeel (AI): old\nMy note";
  const changes = changedFields({ ...fields, notes: oldNotes, styleTags: null }, fields);
  assert.equal(changes.styleTags?.role, "top");
  assert.doesNotMatch(changes.notes, /Style tags|Feel \(AI\)/);
  assert.match(changes.notes, /My note$/);
  const retagged = { ...tagEntry, taggedAt: "2026-12-20T00:00:00.000Z" };
  assert.equal(changedFields(fields, productFields(withFacts, retagged)).styleTags, undefined);
  const userSet = { ...fields, styleTags: { ...fields.styleTags, source: "user", formality: 5 } };
  assert.equal(changedFields(userSet, fields).styleTags, undefined);
});

test("store text fills empty fields only, and tag lines refresh without losing the user's notes", () => {
  const before = productFields(scraped);
  const stored = { ...before, notes: before.notes + "\nMy note: pair with wide-leg", material: "My own material note" };
  const changes = changedFields(stored, productFields(withFacts, tagEntry));
  assert.equal(changes.material, undefined);
  assert.equal(changes.description, withFacts.description);
  assert.equal(changes.styleTags?.role, "top");
  assert.match(changes.notes, /My note: pair with wide-leg$/);
  const after = { ...stored, ...changes };
  assert.deepEqual(changedFields(after, productFields(withFacts, tagEntry)), {});
});

test("cardLine keeps a short first sentence only", () => {
  assert.equal(cardLine("Gathered long sleeve T-shirt"), "Gathered long sleeve T-shirt");
  assert.equal(cardLine("x".repeat(200) + "."), "");
  assert.equal(cardLine(""), "");
});
