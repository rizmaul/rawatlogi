// MCP parity with the dashboard: photo management, Gemini generation, carousel images and batch scheduling.
import { test } from "node:test";
import assert from "node:assert/strict";
import { json, setup, STYLE_TOKEN } from "./site";

const base = "/api/copytheirstyle";
const A = "https://s.shopee.co.id/a1";
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);
const PNG_B64 = btoa(String.fromCharCode(...PNG));

async function fixture() {
  const s = await setup();
  const upload = async () => (await json(s.call(base + "/images", { method: "POST", body: PNG }))).id as string;
  const [one, two, three] = [await upload(), await upload(), await upload()];
  const product = await json(
    s.send(base + "/records/product", { name: "Kemeja", category: "Tops", affiliateUrl: A, imageId: one, images: [{ imageId: one }, { imageId: two }, { imageId: three }] }),
  );
  const look = await json(
    s.send(base + "/records/look", {
      title: "Airport look",
      inspiration: "Street style",
      description: "Kemeja putih dan celana lebar.",
      pieces: [{ piece: "Kemeja putih", productId: product.id, match: "similar" }],
      approved: true,
    }),
  );
  return { ...s, one, two, three, product, look };
}
function mockGemini() {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith("https://generativelanguage.googleapis.com/")) return real(input, init);
    calls++;
    return Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "image", mime_type: "image/png", data: PNG_B64 }] }] });
  }) as typeof fetch;
  return { calls: () => calls, restore: () => (globalThis.fetch = real) };
}

test("MCP lists a tool for every dashboard action", async () => {
  const s = await setup();
  try {
    const names = (await json(s.mcp("copytheirstyle", "style-token", "tools/list"))).result?.tools?.map((t: any) => t.name)
      ?? (await s.tool("get_workspace_summary", {}), []);
    const listed = names.length ? names : (await json(s.mcp("copytheirstyle", (s as any).env.MCP_TOKEN, "tools/list"))).result.tools.map((t: any) => t.name);
    for (const name of ["set_product_photos", "generate_product_mockup", "generate_look_images", "remove_look_images", "generate_captions", "schedule_posts", "delete_records"])
      assert.ok(listed.includes(name), name);
  } finally {
    await s.mf.dispose();
  }
});

test("set_product_photos reorders, picks the thumbnail and deletes removed photos", async () => {
  const s = await fixture();
  try {
    const r = await s.tool("set_product_photos", { productId: s.product.id, imageIds: [s.three, s.one], thumbnailId: s.three });
    assert.equal(r.isError, false, r.text);
    assert.deepEqual(r.data.data.images.map((i: any) => i.imageId), [s.three, s.one]);
    assert.equal(r.data.data.imageId, s.three);
    assert.equal((await s.call(`${base}/images/${s.two}`)).status, 404, "removed photo file deleted");
    // Dropping the thumbnail falls back to the first photo left.
    const r2 = await s.tool("set_product_photos", { productId: s.product.id, imageIds: [s.one] });
    assert.equal(r2.data.data.imageId, s.one);
    assert.match((await s.tool("set_product_photos", { productId: s.product.id, imageIds: [crypto.randomUUID()] })).text, /Not this product's photos/);
    assert.match((await s.tool("set_product_photos", { productId: s.product.id, thumbnailId: s.two })).text, /must be one of/);
  } finally {
    await s.mf.dispose();
  }
});

test("Gemini tools: mockup and look images over MCP, then remove look images", async () => {
  const s = await fixture();
  const g = mockGemini();
  try {
    s.env.GEMINI_API_KEY = "test-key";
    const mock = await s.tool("generate_product_mockup", { productId: s.product.id });
    assert.equal(mock.isError, false, mock.text);
    assert.deepEqual(mock.data.product.data.images.map((i: any) => i.imageId).slice(0, 2), [s.one, mock.data.imageId]);

    const made = await s.tool("generate_look_images", { lookId: s.look.id });
    assert.equal(made.isError, false, made.text);
    assert.ok(made.data.generated >= 1);
    const ids = made.data.generatedImages.map((i: any) => i.imageId);
    assert.equal(g.calls(), 2);

    const removed = await s.tool("remove_look_images", { lookId: s.look.id, imageIds: ids });
    assert.equal(removed.isError, false, removed.text);
    assert.equal(removed.data.data.generatedImages.length, 0);
    assert.equal((await s.call(`${base}/images/${ids[0]}`)).status, 404);
  } finally {
    g.restore();
    await s.mf.dispose();
  }
});

test("generate_captions reports a missing Gemini key as a tool error", async () => {
  const s = await fixture();
  try {
    const r = await s.tool("generate_captions", { lookId: s.look.id, platforms: ["x"] });
    assert.equal(r.isError, true);
  } finally {
    await s.mf.dispose();
  }
});

test("carousel images via upload_image postId, and schedule_posts in a batch", async () => {
  const s = await fixture();
  try {
    const post = async (title: string) =>
      (await s.tool("create_post", { lookId: s.look.id, title, platform: "tiktok", productIds: [s.product.id], segments: ["Outfit bandara simpel ✨ #afiliasi"] })).data;
    const [p1, p2] = [await post("One"), await post("Two")];
    assert.ok(p1?.id, "post created");
    const up = await s.tool("upload_image", { postId: p1.id, imageBase64: PNG_B64 });
    assert.equal(up.isError, false, up.text);
    assert.deepEqual(up.data.post.data.images, [up.data.image.id]);
    const reordered = await s.tool("update_post", { postId: p1.id, images: [s.one, up.data.image.id] });
    assert.equal(reordered.isError, false, reordered.text);
    assert.deepEqual(reordered.data.data.images, [s.one, up.data.image.id]);

    const batch = await s.tool("schedule_posts", {
      items: [
        { postId: p1.id, scheduledAtJakarta: "2026-12-20T09:00" },
        { postId: p2.id, scheduledAtJakarta: "tomorrow" },
        { postId: "missing", status: "draft" },
      ],
    });
    assert.equal(batch.isError, false, batch.text);
    assert.equal(batch.data.saved.length, 1);
    assert.equal(batch.data.saved[0].scheduledAt, "2026-12-20T02:00:00.000Z");
    assert.equal(batch.data.failed.length, 2);
  } finally {
    await s.mf.dispose();
  }
});
