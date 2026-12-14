import { test } from "node:test";
import assert from "node:assert/strict";
import { json, setup, STYLE_RUNNER } from "./site";
import { writingContractIssues } from "../shared/copytheirstyle/writing";
import { weightedLength } from "../shared/copytheirstyle/model";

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

test("MCP writing and styling sessions are validated and create one draft per platform", async () => {
  const { mf, tool, a, b, look, send } = await seed();
  try {
    const brief = await tool("get_writing_brief", { lookId: look.id });
    assert.equal(brief.data.products.length, 2);
    assert.equal(brief.data.readyToSave, true);
    const saved = await tool("save_writing_session", { lookId: look.id, topic: { title: "Copy the airport look" }, draft: draft() });
    assert.equal(saved.isError, false, saved.text);
    assert.equal(saved.data.postIds.length, 5);
    const posts = (await json(send(base + "/state", undefined, "GET"))).posts;
    const pin = posts.find((p: any) => p.data.platform === "pinterest");
    assert.equal(pin.data.linkUrl, A);
    assert.equal(pin.data.headline, "Outfit bandara simpel ala Korean style");
    assert.deepEqual(pin.data.productIds.sort(), [a, b].sort());
    const bad = await tool("save_writing_session", { lookId: look.id, topic: { title: "Bad" }, draft: draft({ x: ["no link here"] }) });
    assert.equal(bad.isError, true);
    assert.match(bad.text, /Draft contract check failed/);
    const styling = (over: Record<string, unknown>) =>
      tool("save_styling_session", {
        lookId: look.id,
        topic: { title: "Find the sneakers" },
        report: { summary: "Simpel.", pieces: [{ piece: "Sneakers", productIds: [], match: "none", note: "" }], shoppingList: [{ piece: "Sneakers", searchQuery: "sneakers putih wanita", why: "Belum ada" }], warnings: [], ...over },
      });
    assert.equal((await styling({})).isError, false);
    const invented = await styling({ pieces: [{ piece: "Tas", productIds: ["not-in-catalogue"], match: "similar", note: "" }] });
    assert.equal(invented.isError, true);
    assert.match(invented.text, /not in the catalogue/);
  } finally {
    await mf.dispose();
  }
});

test("the local runner flow queues, claims and finishes a writing session", async () => {
  const { mf, send, look } = await seed();
  try {
    const queue = () => send(base + "/sessions", { kind: "writing", lookId: look.id, topics: [{ title: "Copy the airport look" }] });
    assert.match((await json(queue())).error, /Add an API key/);
    const saved = await send(base + "/settings/ai", { baseUrl: "https://api.example.com/v1", model: "test-model", apiKey: "test-key-not-real" }, "PUT");
    assert.equal(saved.status, 200);
    assert.equal((await json(saved)).hasApiKey, true);
    const queued = await queue();
    assert.equal(queued.status, 202);
    const auth = { Authorization: "Bearer " + STYLE_RUNNER };
    assert.equal((await send(base + "/runner/claim", {}, "POST", { Authorization: "Bearer wrong" })).status, 401);
    const { job } = await json(send(base + "/runner/claim", {}, "POST", auth));
    assert.equal(job.payload.products.length, 2);
    assert.equal(job.payload.look.id, look.id);
    const config = await json(send(base + "/runner/config?purpose=content", undefined, "GET", auth));
    assert.match(config.prompts.writing, /Copy Their Style/);
    const finish = await json(send(`${base}/runner/${job.id}/finish`, { claimToken: job.claimToken, result: draft() }, "POST", auth));
    assert.equal(finish.ok, true);
    const state = await json(send(base + "/state", undefined, "GET"));
    assert.equal(state.posts.length, 5);
    assert.equal(state.sessions[0].status, "completed");
    assert.equal(state.jobs[0].payload.catalogue, undefined, "state does not echo job snapshots");
  } finally {
    await mf.dispose();
  }
});

test("AI generation routes are local-only in production", async () => {
  const { mf, env, send, look } = await seed();
  try {
    env.APP_MODE = "production";
    const r = await send(base + "/sessions", { kind: "writing", lookId: look.id, topics: [{ title: "x".repeat(5) }] });
    assert.equal(r.status, 400);
    assert.match((await json(r)).error, /runs only in the local app/);
  } finally {
    await mf.dispose();
  }
});
