import { test } from "node:test";
import assert from "node:assert/strict";
import { resolvePath } from "../src/shell/apps";
import { json, RAWATLOGI_TOKEN, setup, STYLE_TOKEN } from "./site";

test("site paths resolve to the picker, an app, a legacy redirect, or not found", () => {
  assert.deepEqual(resolvePath("/"), { kind: "picker" });
  const raw = resolvePath("/rawatlogi/products");
  assert.equal(raw.kind === "app" && raw.app.id, "rawatlogi");
  const style = resolvePath("/copytheirstyle/looks/");
  assert.equal(style.kind === "app" && style.app.id, "copytheirstyle");
  assert.deepEqual(resolvePath("/research/new", "?product=a"), { kind: "redirect", to: "/rawatlogi/research/new?product=a" });
  // The old blank Starter app was replaced by Copy Their Style.
  assert.deepEqual(resolvePath("/starter/anything"), { kind: "redirect", to: "/copytheirstyle" });
  assert.deepEqual(resolvePath("/copytheirstylex"), { kind: "notFound" });
  assert.deepEqual(resolvePath("/nope"), { kind: "notFound" });
});

test("each app's API is mounted under its own prefix", async () => {
  const { mf, call } = await setup();
  try {
    assert.equal((await json(call("/api/rawatlogi/health"))).provider, "api");
    const style = await json(call("/api/copytheirstyle/health"));
    assert.equal(style.app, "copytheirstyle");
    assert.equal(style.storage, true);
    // Legacy unprefixed endpoints still reach Rawatlogi.
    assert.equal((await json(call("/api/health"))).provider, "api");
    assert.equal((await call("/api/starter/health")).status, 404);
    assert.equal(await (await call("/copytheirstyle")).text(), "ui");
  } finally {
    await mf.dispose();
  }
});

test("Copy Their Style records live only in its own database", async () => {
  const { mf, send, call, rawatlogiDb, styleDb } = await setup();
  try {
    const created = await send("/api/copytheirstyle/records/product", { name: "Kemeja Linen", category: "Tops", affiliateUrl: "https://s.shopee.co.id/abc" });
    assert.equal(created.status, 201);
    assert.equal((await styleDb.prepare("SELECT COUNT(*) n FROM records").first<{ n: number }>())!.n, 1);
    assert.equal((await rawatlogiDb.prepare("SELECT COUNT(*) n FROM records").first<{ n: number }>())!.n, 0);
    assert.equal(JSON.stringify(await json(call("/api/rawatlogi/state"))).includes("Kemeja Linen"), false);
    // Rawatlogi's record kinds do not exist here, and vice versa.
    assert.equal((await send("/api/copytheirstyle/records/evidence", {})).status, 404);
    assert.equal((await send("/api/rawatlogi/records/look", {})).status, 404);
  } finally {
    await mf.dispose();
  }
});

test("one MCP token opens both apps' endpoints, and a wrong token opens neither", async () => {
  const { mf, mcp } = await setup();
  try {
    assert.equal(STYLE_TOKEN, RAWATLOGI_TOKEN);
    const wrong = "x".repeat(40);
    assert.equal((await mcp("copytheirstyle", wrong, "tools/list")).status, 401);
    assert.equal((await mcp("rawatlogi", wrong, "tools/list")).status, 401);
    const raw = await json(mcp("rawatlogi", RAWATLOGI_TOKEN, "initialize", { protocolVersion: "2025-06-18" }));
    assert.equal(raw.result.serverInfo.name, "rawatlogi");
    const style = await json(mcp("copytheirstyle", STYLE_TOKEN, "initialize", { protocolVersion: "2025-06-18" }));
    assert.equal(style.result.serverInfo.name, "copytheirstyle");
    const tools = (await json(mcp("copytheirstyle", STYLE_TOKEN, "tools/list"))).result.tools.map((t: { name: string }) => t.name);
    for (const name of ["create_product", "create_look", "get_styling_brief", "get_writing_brief", "save_drafts"])
      assert.ok(tools.includes(name), name);
    assert.equal(tools.includes("search_publications"), false);
  } finally {
    await mf.dispose();
  }
});
