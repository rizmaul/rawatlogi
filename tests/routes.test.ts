import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE_PATH, parseRoute, routeHref } from "../src/apps/rawatlogi/lib/routes";
const p = (path: string) => BASE_PATH + path;
test("new-session and session-detail URLs preserve their context", () => {
  assert.equal(parseRoute(p("/research/new"), "?product=abc").page, "researchNew");
  assert.equal(parseRoute(p("/studio/new"), "?product=abc").selected, "abc");
  assert.equal(routeHref("researchNew", "abc"), p("/research/new?product=abc"));
  assert.equal(parseRoute(p("/research/sessions/session-1")).sessionId, "session-1");
  assert.equal(parseRoute(p("/studio/sessions/session-2")).page, "studioSession");
  assert.equal(routeHref("studioSession", "s1"), p("/studio/sessions/s1"));
});
test("each workspace section has a distinct directly loadable path", () => {
  for (const [page, path] of [
    ["overview", "/rawatlogi"],
    ["products", "/rawatlogi/products"],
    ["research", "/rawatlogi/research"],
    ["studio", "/rawatlogi/studio"],
    ["calendar", "/rawatlogi/calendar"],
    ["settings", "/rawatlogi/settings"],
  ] as const) {
    assert.equal(routeHref(page), path);
    assert.equal(parseRoute(path).page, page);
    assert.equal(parseRoute(path).notFound, false);
  }
  assert.equal(parseRoute("/rawatlogi/").page, "overview");
});
test("product detail paths preserve exact identity", () => {
  assert.equal(routeHref("products", "product 42"), p("/products/product%2042"));
  assert.deepEqual(parseRoute(p("/products/product%2042")), {
    page: "products",
    selected: "product 42",
    notFound: false,
  });
  assert.equal(parseRoute(p("/products/abc/extra")).notFound, true);
  assert.equal(parseRoute(p("/products/%ZZ")).notFound, true);
});
test("research and studio URLs preserve selected product across reloads", () => {
  assert.equal(routeHref("research", "p&2"), p("/research?product=p%262"));
  assert.equal(parseRoute(p("/research"), "?product=p%262").selected, "p&2");
  assert.equal(parseRoute(p("/studio"), "?product=p%262").selected, "p&2");
  assert.equal(parseRoute(p("/products"), "?product=ignore").selected, "");
});
test("trailing slashes resolve and unknown routes show not found", () => {
  assert.equal(parseRoute(p("/calendar/")).page, "calendar");
  assert.equal(parseRoute(p("/does-not-exist")).notFound, true);
});
test("paths outside the Rawatlogi prefix are not Rawatlogi pages", () => {
  assert.equal(parseRoute("/products").notFound, true);
  assert.equal(parseRoute("/starter").notFound, true);
  assert.equal(parseRoute("/rawatlogix").notFound, true);
});
