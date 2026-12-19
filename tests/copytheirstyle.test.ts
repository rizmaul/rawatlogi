import { test } from "node:test";
import assert from "node:assert/strict";
import { json, setup, STYLE_TOKEN } from "./site";
import { writingContractIssues } from "../shared/copytheirstyle/writing";
import { urlsIn, weightedLength } from "../shared/copytheirstyle/model";

const A = "https://s.shopee.co.id/a1";
const B = "https://vt.tokopedia.com/b2";
const base = "/api/copytheirstyle";
const draft = (over: Record<string, unknown> = {}) => ({
  title: "Airport look",
  headline: "Outfit bandara simpel ala Korean style",
  pinterestLink: A,
  x: ["Outfit bandara yang kelihatan mahal padahal simpel banget 👀", `Kuncinya atasan rajut krem + celana lebar. Link afiliasi: ${A} ${B}`],
  threads: ["Outfit bandara ini simpel tapi kelihatan rapi.", `Atasan rajutnya mirip, celananya juga. Link afiliasi: ${A}`],
  facebook: [`Outfit bandara simpel: rajut krem + celana lebar.\n\nLink afiliasi:\n${A}\n${B}\n\n#copytheirstyle`],
  pinterest: ["Ide outfit bandara: atasan rajut krem dan celana lebar. Versi mirip yang gampang dicari. #afiliasi #koreanstyle"],
  tiktok: ["Outfit bandara simpel yang bisa kamu tiru ✨ Semua item ada di keranjang kuning. #afiliasi #copytheirstyle"],
  warnings: [],
  aesthetic: "korean",
  series: "copy-the-look",
  ...over,
});

async function seed() {
  const s = await setup();
  const product = async (name: string, url: string, confirmed = true) =>
    (await json(s.send(base + "/records/product", { name, category: "Tops", affiliateUrl: url, confirmed, price: 150000 }))).id as string;
  const a = await product("Rajut Krem", A);
  const b = await product("Celana Kulot", B);
  const look = await json(
    s.send(base + "/records/look", {
      title: "Airport look",
      inspiration: "Street style, bandara",
      description: "Atasan rajut krem, celana lebar, sneakers putih.",
      pieces: [
        { piece: "Atasan rajut krem", productId: a, match: "similar" },
        { piece: "Celana lebar", productId: b, match: "similar" },
        { piece: "Sneakers putih" },
      ],
      approved: true,
    }),
  );
  return { ...s, a, b, look };
}

test("writing contract checks links, disclosure and lengths per platform", () => {
  assert.deepEqual(writingContractIssues(draft() as any, [A, B]), []);
  const bad = writingContractIssues(
    draft({ x: ["Link: https://evil.example/x"], tiktok: [`Beli di ${A}`], pinterestLink: "https://other.example" }) as any,
    [A, B],
  );
  assert.ok(bad.some((i) => i.startsWith("x: use only")));
  assert.ok(bad.some((i) => i.startsWith("x: put a clear afiliasi")));
  assert.ok(bad.some((i) => i.startsWith("tiktok: do not put URLs")));
  assert.ok(bad.some((i) => i.startsWith("pinterestLink")));
  assert.equal(weightedLength(`a ${A}`, "x"), 25);
  assert.ok(writingContractIssues(draft({ threads: ["x".repeat(501), `Link afiliasi ${A}`] }) as any, [A]).some((i) => i.includes("shorten segment 1")));
});

test("looks enforce honest matches and approval rules", async () => {
  const { mf, send, a } = await seed();
  try {
    const exactNoNote = await send(base + "/records/look", { title: "L", pieces: [{ piece: "Tas", productId: a, match: "exact" }] });
    assert.equal(exactNoNote.status, 400);
    assert.match((await json(exactNoNote)).error, /exact match needs/);
    const approvedEmpty = await send(base + "/records/look", { title: "L", description: "x", pieces: [{ piece: "Tas" }], approved: true });
    assert.equal(approvedEmpty.status, 400);
    const unknownProduct = await send(base + "/records/look", { title: "L", pieces: [{ piece: "Tas", productId: "nope" }] });
    assert.equal(unknownProduct.status, 404);
    const exact = await send(base + "/records/look", { title: "L", pieces: [{ piece: "Tas", productId: a, match: "exact", note: "Brand tagged in her post" }] });
    assert.equal(exact.status, 201);
  } finally {
    await mf.dispose();
  }
});

test("posts accept only linked products' links and need approved inputs", async () => {
  const { mf, send, a, b, look } = await seed();
  try {
    const post = (over: Record<string, unknown>) => send(base + "/records/post", { title: "P", platform: "x", segments: ["Hi"], ...over });
    assert.equal((await post({ productIds: [a], segments: ["Cek https://evil.example/x"] })).status, 400);
    assert.equal((await post({ productIds: [], segments: [`Link ${A}`] })).status, 400);
    assert.equal((await post({ platform: "tiktok", productIds: [a], segments: [`Link ${A}`] })).status, 400);
    assert.equal((await post({ platform: "tiktok", segments: ["a", "b"] })).status, 400);
    assert.equal((await post({ platform: "pinterest", productIds: [a], linkUrl: B })).status, 400);
    const ok = await json(post({ lookId: look.id, productIds: [a, b], segments: [`Mirip banget. Link afiliasi: ${A}`] }));
    // Approving needs the look approved; unapprove it, then try.
    const lookNow = await json(send(base + "/records/look/" + look.id, { version: look.version, data: { ...look.data, approved: false } }, "PUT"));
    const approve = await send(base + "/records/post/" + ok.id, { version: ok.version, data: { ...ok.data, status: "approved" } }, "PUT");
    assert.match((await json(approve)).error, /Approve the look/);
    await send(base + "/records/look/" + look.id, { version: lookNow.version, data: { ...lookNow.data, approved: true } }, "PUT");
    const approved = await json(send(base + "/records/post/" + ok.id, { version: ok.version, data: { ...ok.data, status: "approved" } }, "PUT"));
    assert.equal(approved.data.status, "approved");
    // Changing a linked product sends the approved post back to draft.
    const prod = (await json(send(base + "/state", undefined, "GET"))).products.find((p: any) => p.id === a);
    await send(base + "/records/product/" + a, { version: prod.version, data: { ...prod.data, price: 99000 } }, "PUT");
    const after = (await json(send(base + "/state", undefined, "GET"))).posts.find((p: any) => p.id === ok.id);
    assert.equal(after.data.status, "draft");
    assert.match(after.data.warnings.join(" "), /product details changed/);
    // A product used by a look cannot be deleted.
    assert.equal((await send(base + "/records/product/" + a, undefined, "DELETE")).status, 400);
  } finally {
    await mf.dispose();
  }
});

test("MCP briefs carry guidelines, save_drafts is validated and creates one draft per platform", async () => {
  const { mf, tool, a, b, look, send } = await seed();
  try {
    const brief = await tool("get_writing_brief", { lookId: look.id });
    assert.equal(brief.data.products.length, 2);
    assert.equal(brief.data.readyToSave, true);
    assert.match(brief.data.guidelines, /HONESTY RULES/);
    const styling = await tool("get_styling_brief", { lookId: look.id });
    assert.match(styling.data.guidelines, /exact/);
    assert.match(styling.data.workflow, /update_look/);
    const saved = await tool("save_drafts", { lookId: look.id, draft: draft() });
    assert.equal(saved.isError, false, saved.text);
    assert.equal(saved.data.postIds.length, 5);
    const posts = (await json(send(base + "/state", undefined, "GET"))).posts;
    const pin = posts.find((p: any) => p.data.platform === "pinterest");
    assert.equal(pin.data.linkUrl, A);
    assert.equal(pin.data.headline, "Outfit bandara simpel ala Korean style");
    assert.deepEqual(pin.data.productIds.sort(), [a, b].sort());
    assert.ok(posts.every((p: any) => p.data.status === "draft"), "saved drafts are never approved");
    const bad = await tool("save_drafts", { lookId: look.id, draft: draft({ x: ["no link here"] }) });
    assert.equal(bad.isError, true);
    assert.match(bad.text, /Draft contract check failed/);
    const both = await tool("save_drafts", { lookId: look.id, productId: a, draft: draft() });
    assert.equal(both.isError, true);
  } finally {
    await mf.dispose();
  }
});

test("no AI generation: state has no jobs or sessions, and the old AI routes and tools are gone", async () => {
  const { mf, mcp, send, look } = await seed();
  try {
    const state = await json(send(base + "/state", undefined, "GET"));
    assert.deepEqual(Object.keys(state).sort(), ["brands", "looks", "posts", "products"]);
    for (const [path, method] of [
      ["/sessions", "POST"],
      ["/sessions/external", "POST"],
      ["/topics/generate", "POST"],
      ["/settings/ai", "GET"],
      ["/settings/prompts", "GET"],
      ["/runner/claim", "POST"],
    ] as const)
      assert.equal((await send(base + path, method === "POST" ? { lookId: look.id } : undefined, method)).status, 404, path);
    const listed = (await json(mcp("copytheirstyle", STYLE_TOKEN, "tools/list"))).result.tools.map((t: any) => t.name);
    for (const removed of ["save_styling_session", "save_writing_session", "list_sessions", "get_session", "list_jobs", "queue_sessions", "queue_topic_suggestions", "retry_session", "get_prompts", "update_prompts", "get_ai_settings"])
      assert.ok(!listed.includes(removed), removed);
    assert.ok(listed.includes("save_drafts"));
  } finally {
    await mf.dispose();
  }
});

// A valid 1x1 PNG.
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);
const PNG_B64 = btoa(String.fromCharCode(...PNG));

test("look images: Gemini gets the chosen product photos, results are stored and cleaned up", async () => {
  const s = await seed();
  const realFetch = globalThis.fetch;
  const calls: { url: string; headers: Headers; body: any }[] = [];
  let reply: () => Response = () =>
    Response.json({
      status: "completed",
      steps: [
        { type: "thought", content: [{ type: "image", mime_type: "image/png", data: btoa("draft") }] },
        { type: "model_output", content: [{ type: "image", mime_type: "image/png", data: PNG_B64 }, { type: "text", text: "Look 1" }] },
        { type: "model_output", content: [{ type: "image", mime_type: "image/png", data: PNG_B64 + "" }] },
        { type: "model_output", content: [{ inlineData: { mimeType: "image/png", data: btoa(String.fromCharCode(...PNG, 0)) } }] },
      ],
    });
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith("https://generativelanguage.googleapis.com/")) return realFetch(input, init);
    calls.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return reply();
  }) as typeof fetch;
  try {
    const { send, call, env, a, b } = s;
    const upload = await json(call(base + "/images", { method: "POST", body: PNG }));
    const product = await json(send(base + "/records/product", { name: "Jaket Denim", category: "Outerwear", affiliateUrl: A, imageId: upload.id }));
    const lookRec = await json(
      send(base + "/records/look", {
        title: "Denim look",
        pieces: [
          { piece: "Jaket denim", productId: product.id },
          { piece: "Rajut", productId: a },
        ],
      }),
    );
    const path = `${base}/looks/${lookRec.id}/images`;

    // No key: generation is off and Gemini is never called.
    assert.equal((await send(path, { productIds: [product.id] })).status, 503);
    assert.equal(calls.length, 0);
    env.GEMINI_API_KEY = "test-key";

    assert.match((await json(send(path, { productIds: [b] }))).error, /not one of this look's pieces/);
    assert.match((await json(send(path, { productIds: [a] }))).error, /has no photo/);

    const made = await send(path, { productIds: [product.id] });
    assert.equal(made.status, 201);
    const result: any = await made.json();
    assert.equal(result.generated, 2, "duplicates and thought images are skipped");
    assert.equal(calls.length, 1);
    const sent = calls[0];
    assert.equal(sent.headers.get("x-goog-api-key"), "test-key");
    assert.equal(sent.body.model, "gemini-nano-banana-3");
    assert.equal(sent.body.response_format.aspect_ratio, "9:16");
    const parts = sent.body.input;
    assert.equal(parts.filter((p: any) => p.type === "image").length, 1);
    assert.match(parts[0].text, /MULTI-IMAGE OUTPUT RULE/);
    assert.match(parts[0].text, /Image 1: Jaket Denim \(Outerwear\)/);
    const generated = result.look.data.generatedImages;
    assert.equal(generated.length, 2);
    assert.deepEqual(generated[0].productIds, [product.id]);
    const stored = await call(`${base}/images/${generated[0].imageId}`);
    assert.equal(stored.status, 200);
    assert.equal(stored.headers.get("content-type"), "image/png");

    // Gemini errors are reported without generating anything.
    reply = () => Response.json({ error: { message: "quota exceeded" } }, { status: 429 });
    const limited = await send(path, { productIds: [product.id] });
    assert.equal(limited.status, 429);
    assert.match(((await limited.json()) as any).error, /quota exceeded/);
    reply = () => Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "blocked" }] }] });
    assert.match((await json(send(path, { productIds: [product.id] }))).error, /no images/);

    // The daily cap stops further requests before Gemini is called.
    env.GEMINI_DAILY_LIMIT = "3";
    const before = calls.length;
    const capped = await send(path, { productIds: [product.id] });
    assert.equal(capped.status, 429);
    assert.match(((await capped.json()) as any).error, /daily limit of 3/);
    assert.equal(calls.length, before);

    // Removing a generated image in the form deletes it from storage on save; the other stays.
    const current = result.look;
    const kept = generated.slice(1);
    const saved = await send(`${base}/records/look/${lookRec.id}`, { version: current.version, data: { ...current.data, generatedImages: kept } }, "PUT");
    assert.equal(saved.status, 200);
    assert.equal((await call(`${base}/images/${generated[0].imageId}`)).status, 404);
    assert.equal((await call(`${base}/images/${generated[1].imageId}`)).status, 200);

    // Deleting the look deletes its generated images too.
    assert.equal((await send(`${base}/records/look/${lookRec.id}`, undefined, "DELETE")).status, 200);
    assert.equal((await call(`${base}/images/${generated[1].imageId}`)).status, 404);

  } finally {
    globalThis.fetch = realFetch;
    await s.mf.dispose();
  }
});

test("look image prompt follows the look's style, occasion and description", async () => {
  const { lookImagePrompt } = await import("../shared/copytheirstyle/lookImagePrompt");
  const products = [{ name: "Blazer", category: "Outerwear" }];
  const formal = lookImagePrompt(products, { aesthetic: "formal", occasion: "Kondangan", description: "Navy blazer over a white shirt." });
  assert.match(formal, /style "Party & formal"; occasion "Kondangan"/);
  assert.match(formal, /hotel lobby/);
  assert.doesNotMatch(formal, /laundromat|\{\{SETTINGS\}\}/);
  assert.match(formal, /LOOK DESCRIPTION[^\n]*\nNavy blazer over a white shirt\./);
  const plain = lookImagePrompt(products);
  assert.match(plain, /no style set/);
  assert.match(plain, /laundromat/);
  assert.doesNotMatch(plain, /LOOK DESCRIPTION/);
});

test("look image prompt offers the whole shot library in a shuffled order", async () => {
  const { lookImagePrompt, SHOT_LIBRARY } = await import("../shared/copytheirstyle/lookImagePrompt");
  assert.ok(SHOT_LIBRARY.length >= 18);
  const products = [{ name: "Blazer", category: "Outerwear" }];
  const order = (seed: number) => {
    let x = seed;
    const prompt = lookImagePrompt(products, {}, () => ((x = (x * 9301 + 49297) % 233280) / 233280));
    assert.doesNotMatch(prompt, /\{\{SHOTS\}\}/);
    return SHOT_LIBRARY.map((s) => prompt.indexOf(`. ${s.name}: `)).map((i) => (assert.ok(i > 0), i));
  };
  assert.notDeepEqual(order(1), order(2));
});

test("brands: own table, unique names, product links checked and delete protected", async () => {
  const { mf, send, a, tool } = await seed();
  try {
    const created = await send(base + "/brands", { name: "Erigo", origin: "local", priceTier: "mid", instagram: "@erigo.store" });
    assert.equal(created.status, 201);
    const erigo = await json(created);
    assert.equal(erigo.data.instagram, "erigo.store", "the @ is stripped from handles");
    const dup = await send(base + "/brands", { name: "  ERIGO " });
    assert.equal(dup.status, 409, "names are unique regardless of case");
    assert.equal((await send(base + "/brands", { name: "Bad", instagram: "https://instagram.com/x" })).status, 400);

    // A product can only link a brand that exists.
    const missing = await send(base + "/records/product", { name: "Kaos", category: "Tops", affiliateUrl: A, brandId: "no-such-brand" });
    assert.equal(missing.status, 404);
    const state = await json(send(base + "/state", undefined, "GET"));
    assert.equal(state.brands.length, 1);
    const product = state.products.find((p: any) => p.id === a);
    const linked = await send(base + "/records/product/" + a, { version: product.version, data: { ...product.data, brandId: erigo.id } }, "PUT");
    assert.equal(linked.status, 200);

    // A brand with products cannot be deleted; it can once the product moves away.
    const refused = await send(base + "/brands/" + erigo.id, undefined, "DELETE");
    assert.equal(refused.status, 400);
    assert.match((await json(refused)).error, /1 product/);
    const renamed = await send(base + "/brands/" + erigo.id, { version: 1, data: { ...erigo.data, name: "Erigo Store" } }, "PUT");
    assert.equal(renamed.status, 200);
    assert.equal((await send(base + "/brands/" + erigo.id, { version: 1, data: erigo.data }, "PUT")).status, 409, "stale version");

    // MCP: brands are listed with their products, and products carry the brand name.
    const listed = await tool("list_brands", {});
    assert.equal(listed.data.items[0].name, "Erigo Store");
    assert.equal(listed.data.items[0].products, 1);
    const got = await tool("get_product", { productId: a });
    assert.equal(got.data.brand.name, "Erigo Store");
    const brief = await tool("get_writing_brief", { productId: a });
    assert.equal(brief.data.products[0].brand.name, "Erigo Store");

    const latest = await json(send(base + "/state", undefined, "GET"));
    const p2 = latest.products.find((p: any) => p.id === a);
    await send(base + "/records/product/" + a, { version: p2.version, data: { ...p2.data, brandId: "" } }, "PUT");
    assert.equal((await send(base + "/brands/" + erigo.id, undefined, "DELETE")).status, 200);
    const exported = await json(send(base + "/export", undefined, "GET"));
    assert.ok(Array.isArray(exported.brands));
  } finally {
    await mf.dispose();
  }
});

test("migration 0004 turns product brand text into linked brand rows", async () => {
  const { readFile } = await import("node:fs/promises");
  const { mf, styleDb, send } = await setup();
  try {
    const legacy = (id: string, brand: string) =>
      styleDb
        .prepare("INSERT INTO records(id,kind,data,created_at,updated_at) VALUES(?,'product',?,?,?)")
        .bind(id, JSON.stringify({ name: "Item " + id, brand, category: "Tops", affiliateUrl: A }), "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z")
        .run();
    await legacy("p1", "Erigo");
    await legacy("p2", " erigo ");
    await legacy("p3", "Uniqlo");
    await legacy("p4", "");
    const sql = await readFile(new URL("../migrations/copytheirstyle/0004_brands.sql", import.meta.url), "utf8");
    for (const statement of sql.replace(/^--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean)) await styleDb.prepare(statement).run();
    const state = await json(send(base + "/state", undefined, "GET"));
    assert.deepEqual(state.brands.map((b: any) => b.data.name).sort(), ["Erigo", "Uniqlo"]);
    const brandOf = (id: string) => state.brands.find((b: any) => b.id === state.products.find((p: any) => p.id === id).data.brandId)?.data.name;
    assert.equal(brandOf("p1"), "Erigo");
    assert.equal(brandOf("p2"), "Erigo", "names differing only in case and spaces share one brand");
    assert.equal(brandOf("p3"), "Uniqlo");
    assert.equal(state.products.find((p: any) => p.id === "p4").data.brandId, "");
    assert.ok(state.products.every((p: any) => !("brand" in p.data)));
  } finally {
    await mf.dispose();
  }
});

test("product cards: stored with the product, kept by MCP edits, replaced and deleted cleanly", async () => {
  const s = await seed();
  try {
    const { send, call, tool } = s;
    const upload = async () => (await json(call(base + "/images", { method: "POST", body: PNG }))).id as string;
    const photo = await upload();
    const created = await json(send(base + "/records/product", { name: "Kemeja Linen", category: "Tops", affiliateUrl: A, imageId: photo, shortDescription: "Linen adem" }));
    assert.equal(created.data.card, null);
    assert.equal(created.data.shortDescription, "Linen adem");
    assert.equal((await send(base + "/records/product", { name: "x", category: "Tops", affiliateUrl: A, shortDescription: "y".repeat(161) })).status, 400);

    // A card pointing at a missing image is refused.
    const missing = await send(base + `/records/product/${created.id}`, { version: created.version, data: { ...created.data, card: { imageId: crypto.randomUUID(), key: "v1-x" } } }, "PUT");
    assert.equal(missing.status, 400);

    const first = await upload();
    const v2 = await json(send(base + `/records/product/${created.id}`, { version: created.version, data: { ...created.data, card: { imageId: first, key: "v1-a" } } }, "PUT"));
    assert.deepEqual(v2.data.card, { imageId: first, key: "v1-a", sourceImageId: null });

    // MCP edits keep the card; the writing brief does not expose it.
    const edited = await tool("update_product", { productId: created.id, notes: "fits true to size", shortDescription: "Linen adem, oversized" });
    assert.equal(edited.isError, false);
    const after = (await json(send(base + "/state", undefined, "GET"))).products.find((p: any) => p.id === created.id);
    assert.deepEqual(after.data.card, { imageId: first, key: "v1-a", sourceImageId: null });
    assert.equal(after.data.shortDescription, "Linen adem, oversized");
    const brief = await tool("get_writing_brief", { productId: created.id });
    assert.ok(!JSON.stringify(brief.data).includes(first));

    // Replacing the card deletes the old image; deleting the product deletes the card.
    const second = await upload();
    await json(send(base + `/records/product/${created.id}`, { version: after.version, data: { ...after.data, card: { imageId: second, key: "v1-b" } } }, "PUT"));
    assert.equal((await call(`${base}/images/${first}`)).status, 404);
    assert.equal((await call(`${base}/images/${second}`)).status, 200);
    assert.equal((await send(base + `/records/product/${created.id}`, undefined, "DELETE")).status, 200);
    assert.equal((await call(`${base}/images/${second}`)).status, 404);
    assert.equal((await call(`${base}/images/${photo}`)).status, 404);
  } finally {
    await s.mf.dispose();
  }
});

test("a new product card or short description does not reopen approved posts", async () => {
  const s = await seed();
  try {
    const { send, a, look } = s;
    const post = await json(
      send(base + "/records/post", { lookId: look.id, productIds: [a], title: "t", platform: "threads", segments: [`Rajut krem. Link afiliasi: ${A}`], status: "approved" }),
    );
    assert.equal(post.data.status, "approved");
    const state = await json(send(base + "/state", undefined, "GET"));
    const product = state.products.find((p: any) => p.id === a);
    const card = (await json(s.call(base + "/images", { method: "POST", body: PNG }))).id;
    const r = await send(base + `/records/product/${a}`, { version: product.version, data: { ...product.data, shortDescription: "Rajut lembut", card: { imageId: card, key: "v1-z" } } }, "PUT");
    assert.equal(r.status, 200);
    const again = (await json(send(base + "/state", undefined, "GET"))).posts.find((p: any) => p.id === post.id);
    assert.equal(again.data.status, "approved");
  } finally {
    await s.mf.dispose();
  }
});

test("product photos: thumbnail always in the list, removed photos deleted, description readable over MCP", async () => {
  const s = await seed();
  try {
    const { send, call, tool } = s;
    const upload = async () => (await json(call(base + "/images", { method: "POST", body: PNG }))).id as string;
    const [one, two, three] = [await upload(), await upload(), await upload()];
    // A product saved with only a thumbnail (as before, or over MCP) lists it as its first photo.
    const created = await json(send(base + "/records/product", { name: "Kemeja", category: "Tops", affiliateUrl: A, imageId: one, description: "Linen 100%, potongan boxy." }));
    assert.deepEqual(created.data.images, [{ imageId: one, source: "upload" }]);
    const put = (rec: any, data: any) => send(base + `/records/product/${rec.id}`, { version: rec.version, data: { ...rec.data, ...data } }, "PUT");

    // Add photos and make the third the thumbnail.
    const v2 = await json(put(created, { images: [...created.data.images, { imageId: two }, { imageId: three }], imageId: three }));
    assert.equal(v2.data.imageId, three);
    assert.deepEqual(v2.data.images.map((i: any) => i.imageId), [one, two, three]);
    assert.equal((await put(v2, { images: [...v2.data.images, { imageId: crypto.randomUUID() }] })).status, 400);

    // Deleting the thumbnail photo: the next photo becomes the thumbnail and the file is deleted.
    const v3 = await json(put(v2, { images: v2.data.images.filter((i: any) => i.imageId !== three), imageId: null }));
    assert.equal(v3.data.imageId, one);
    assert.equal((await call(`${base}/images/${three}`)).status, 404);
    assert.equal((await call(`${base}/images/${two}`)).status, 200);

    // MCP: description is writable and in the writing brief; photo lists are not.
    assert.equal((await tool("update_product", { productId: created.id, description: "Linen 100%, boxy, panjang 70 cm." })).isError, false);
    const brief = await tool("get_writing_brief", { productId: created.id });
    const product = brief.data.products[0];
    assert.equal(product.description, "Linen 100%, boxy, panjang 70 cm.");
    assert.equal(product.images, undefined);
    const fresh = await tool("get_product", { productId: created.id });
    assert.equal(fresh.data.data.description, "Linen 100%, boxy, panjang 70 cm.");
  } finally {
    await s.mf.dispose();
  }
});

test("product mockup: Gemini gets one photo, the result is added after it as a mockup", async () => {
  const s = await seed();
  const realFetch = globalThis.fetch;
  const calls: any[] = [];
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith("https://generativelanguage.googleapis.com/")) return realFetch(input, init);
    calls.push(JSON.parse(String(init?.body)));
    return Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "image", mime_type: "image/png", data: PNG_B64 }] }] });
  }) as typeof fetch;
  try {
    const { send, call, env } = s;
    const upload = async () => (await json(call(base + "/images", { method: "POST", body: PNG }))).id as string;
    const [one, two] = [await upload(), await upload()];
    const product = await json(send(base + "/records/product", { name: "Jaket", category: "Outerwear", affiliateUrl: A, imageId: one, images: [{ imageId: one }, { imageId: two }] }));
    const path = `${base}/products/${product.id}/mockup`;
    assert.equal((await send(path, { imageId: one })).status, 503);
    env.GEMINI_API_KEY = "test-key";
    assert.match((await json(send(path, { imageId: crypto.randomUUID() }))).error, /not one of this product's photos/);
    const made = await send(path, { imageId: one });
    assert.equal(made.status, 201);
    const result: any = await made.json();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].response_format.aspect_ratio, "1:1");
    assert.equal(calls[0].input.filter((p: any) => p.type === "image").length, 1);
    assert.match(calls[0].input[0].text, /Pure white \(#FFFFFF\)/);
    assert.match(calls[0].input[0].text, /Name: Jaket/);
    const images = result.product.data.images;
    assert.deepEqual(images.map((i: any) => i.imageId), [one, result.imageId, two]);
    assert.equal(images[1].source, "mockup");
    assert.equal(result.product.data.imageId, one, "the thumbnail is unchanged");
    assert.equal((await call(`${base}/images/${result.imageId}`)).status, 200);
  } finally {
    globalThis.fetch = realFetch;
    await s.mf.dispose();
  }
});

test("post images: stored in order, checked, and shared images survive removal from a post", async () => {
  const s = await seed();
  try {
    const { send, call, look, a } = s;
    const upload = async () => (await json(call(base + "/images", { method: "POST", body: PNG }))).id as string;
    const [own, card] = [await upload(), await upload()];
    const state = await json(send(base + "/state", undefined, "GET"));
    const product = state.products.find((p: any) => p.id === a);
    await json(send(base + `/records/product/${a}`, { version: product.version, data: { ...product.data, card: { imageId: card, key: "v1-c" } } }, "PUT"));
    const draft = { lookId: look.id, productIds: [a], title: "Carousel", platform: "tiktok", segments: ["Caption #afiliasi"] };
    assert.equal((await send(base + "/records/post", { ...draft, images: [own, own] })).status, 400);
    assert.equal((await send(base + "/records/post", { ...draft, images: [crypto.randomUUID()] })).status, 400);
    const post = await json(send(base + "/records/post", { ...draft, images: [own, card] }));
    assert.deepEqual(post.data.images, [own, card]);
    // Removing both from the post deletes the post's own image but keeps the product card.
    await json(send(base + `/records/post/${post.id}`, { version: post.version, data: { ...post.data, images: [] } }, "PUT"));
    assert.equal((await call(`${base}/images/${own}`)).status, 404);
    assert.equal((await call(`${base}/images/${card}`)).status, 200);
  } finally {
    await s.mf.dispose();
  }
});

test("captions: Gemini writes only the ticked platforms, a failed check gets one retry, nothing is saved", async () => {
  const s = await seed();
  const realFetch = globalThis.fetch;
  const calls: any[] = [];
  const answers: unknown[] = [];
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith("https://generativelanguage.googleapis.com/")) return realFetch(input, init);
    calls.push(JSON.parse(String(init?.body)));
    const text = JSON.stringify(answers.shift());
    // Thought step first, the answer in the model output, as the Interactions API returns it.
    return Response.json({ status: "completed", steps: [{ type: "thought", content: [{ type: "text", text: "{}" }] }, { type: "model_output", content: [{ type: "text", text }] }] });
  }) as typeof fetch;
  try {
    const { send, call, env, a, b, look } = s;
    const path = base + "/captions";
    const body = { lookId: look.id, productIds: [a, b], platforms: ["tiktok", "x"] };
    assert.equal((await send(path, body)).status, 503, "no key: Gemini is off");
    env.GEMINI_API_KEY = "test-key";
    assert.match((await json(send(path, { ...body, productIds: [] }))).error, /Link products first/);
    assert.match((await json(send(path, { ...body, platforms: [] }))).error, /Tick at least one platform/);

    const good = draft();
    // First answer puts a URL in TikTok (not clickable there); the retry fixes it.
    answers.push({ ...good, tiktok: [`Cek di ${A} #afiliasi`] }, good);
    const res = await send(path, { ...body, guidance: "Fokus ke rajutnya" });
    assert.equal(res.status, 200);
    const out: any = await res.json();
    assert.equal(calls.length, 2, "one retry after the failed check");
    assert.match(calls[1].input, /PREVIOUS ATTEMPT FAILED/);
    assert.match(calls[1].input, /tiktok: do not put URLs/);
    assert.equal(calls[0].model, "gemini-3.5-flash-lite");
    assert.equal(calls[0].response_format.mime_type, "application/json");
    assert.deepEqual(calls[0].response_format.schema.required.filter((k: string) => ["x", "threads", "facebook", "pinterest", "tiktok"].includes(k)), ["x", "tiktok"]);
    assert.match(calls[0].input, /Fokus ke rajutnya/);
    assert.match(calls[0].input, /Rajut Krem/);
    assert.deepEqual(Object.keys(out.captions).sort(), ["tiktok", "x"]);
    assert.deepEqual(out.captions.x, good.x);
    assert.deepEqual(out.issues, []);
    assert.equal(out.pinterestLink, "", "Pinterest was not asked");

    // Still failing after the retry: the captions come back with the remaining issues.
    answers.push({ ...good, x: ["Tanpa link"] }, { ...good, x: ["Masih tanpa link"] });
    const left: any = await json(send(path, body));
    assert.ok(left.issues.some((i: string) => i.startsWith("x: include at least one")));
    assert.deepEqual(left.captions.x, ["Masih tanpa link"], "the retry wins when it is no worse");

    // Captions are never saved as posts, and each request counts toward the daily cap.
    assert.equal(((await json(call(base + "/state"))) as any).posts.length, 0);
  } finally {
    globalThis.fetch = realFetch;
    await s.mf.dispose();
  }
});

test("links followed by punctuation are read without it", () => {
  assert.deepEqual(urlsIn(`Blazer ${A}, Celana ${B}. Cek (${A})! "${B}"`), [A, B, A, B]);
  assert.equal(weightedLength(`${A},`, "x"), 24);
  assert.deepEqual(writingContractIssues(draft({ x: [`Item: ${A}, ${B}. Link afiliasi ya!`] }) as any, [A, B]), []);
});

test("bulk delete: dependencies in one batch, refusals reported, the rest deleted; MCP delete_records", async () => {
  const { mf, send, call, tool, a, b, look } = await seed();
  try {
    const brand = await json(send(base + "/brands", { name: "Brand Hapus" }));
    const branded = await json(send(base + "/records/product", { name: "Kemeja", category: "Tops", affiliateUrl: "https://s.shopee.co.id/k", brandId: brand.id }));
    const post = async (status = "draft", extra = {}) =>
      (await json(send(base + "/records/post", { title: "P", platform: "x", segments: ["Teks"], lookId: look.id, productIds: [a], status, ...extra }))).id as string;
    const draft = await post();
    const state = async () => (await json(call(base + "/state"))) as any;

    // The look, its draft post and product a together: the post goes first, then the look, so the
    // product is no longer in use when its turn comes. The brand still has a product, so it stays.
    const res = await json(
      send(base + "/delete", {
        items: [
          { kind: "look", id: look.id },
          { kind: "post", id: draft },
          { kind: "brand", id: brand.id },
          { kind: "product", id: a },
          { kind: "post", id: draft },
        ],
      }),
    );
    assert.deepEqual(res.deleted.map((d: any) => d.kind), ["post", "look", "product"], "posts, then looks, then products; duplicates once");
    assert.equal(res.deleted[1].name, "Airport look");
    assert.equal(res.refused.length, 1);
    assert.equal(res.refused[0].kind, "brand");
    assert.equal(res.refused[0].name, "Brand Hapus");
    assert.match(res.refused[0].reason, /has 1 product/);
    let s = await state();
    assert.equal(s.looks.length, 0);
    assert.equal(s.posts.length, 0);
    assert.ok(!s.products.some((p: any) => p.id === a));

    // A brand and its product in one batch; unknown IDs are reported, not fatal.
    const both = await json(send(base + "/delete", { items: [{ kind: "brand", id: brand.id }, { kind: "product", id: branded.id }, { kind: "look", id: "nope" }] }));
    assert.deepEqual(both.deleted.map((d: any) => d.kind), ["product", "brand"]);
    assert.match(both.refused[0].reason, /Not found/);

    // Input limits.
    assert.equal((await send(base + "/delete", { items: [] })).status, 400);
    assert.equal((await send(base + "/delete", { items: Array.from({ length: 101 }, (_, i) => ({ kind: "post", id: "x" + i })) })).status, 400);
    assert.equal((await send(base + "/delete", { items: [{ kind: "image", id: "x" }] })).status, 400);

    // MCP: published posts are kept.
    const look2 = await json(send(base + "/records/look", { title: "L2", pieces: [{ piece: "Celana", productId: b }] }));
    const published = (await json(send(base + "/records/post", { title: "Pub", platform: "tiktok", segments: ["Teks #afiliasi"], status: "published", publishedUrl: "https://tiktok.com/x" }))).id;
    const viaMcp = await tool("delete_records", { items: [{ kind: "post", id: published }, { kind: "look", id: look2.id }] });
    assert.equal(viaMcp.isError, false);
    assert.deepEqual(viaMcp.data.deleted.map((d: any) => d.id), [look2.id]);
    assert.match(viaMcp.data.refused[0].reason, /Published posts cannot be deleted/);
    assert.equal((await tool("delete_records", { items: [] })).isError, true);
    s = await state();
    assert.ok(s.posts.some((p: any) => p.id === published));
  } finally {
    await mf.dispose();
  }
});
