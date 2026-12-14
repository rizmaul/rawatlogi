import type { Page } from "../types";
export type Route = {
  page: Page;
  selected: string;
  notFound: boolean;
  sessionId?: string;
  postId?: string;
};
const paths: Record<Page, string> = {
  overview: "/",
  products: "/products",
  research: "/research",
  studio: "/studio",
  calendar: "/calendar",
  settings: "/settings",
  researchNew: "/research/new",
  studioNew: "/studio/new",
  researchSession: "/research/sessions",
  studioSession: "/studio/sessions",
  post: "/studio/posts",
  postNew: "/studio/posts/new",
};
// For session and post pages the second argument is that record's ID.
function localHref(page: Page, productId = "", params: Record<string, string> = {}) {
  if (page === "researchSession" || page === "studioSession" || page === "post")
    return paths[page] + "/" + encodeURIComponent(productId);
  if (page === "postNew") {
    const q = new URLSearchParams({ ...(productId ? { product: productId } : {}), ...params }).toString();
    return paths.postNew + (q ? "?" + q : "");
  }
  if (page === "products")
    return productId
      ? "/products/" + encodeURIComponent(productId)
      : "/products";
  const query =
    productId &&
    ["research", "studio", "researchNew", "studioNew"].includes(page)
      ? "?product=" + encodeURIComponent(productId)
      : "";
  return paths[page] + query;
}
function parseLocalRoute(pathname: string, search = ""): Route {
  const path = pathname.replace(/\/+$/, "") || "/";
  const selected = new URLSearchParams(search).get("product") || "";
  if (path === "/studio/posts/new")
    return { page: "postNew", selected, notFound: false };
  const post = path.match(/^\/studio\/posts\/([^/]+)$/);
  if (post) {
    try {
      return { page: "post", selected: "", postId: decodeURIComponent(post[1]), notFound: false };
    } catch {}
  }
  const session = path.match(/^\/(research|studio)\/sessions\/([^/]+)$/);
  if (session) {
    try {
      return {
        page: session[1] === "research" ? "researchSession" : "studioSession",
        selected: "",
        sessionId: decodeURIComponent(session[2]),
        notFound: false,
      };
    } catch {}
  }
  if (path.startsWith("/products/")) {
    const id = path.slice("/products/".length);
    try {
      if (!id.includes("/"))
        return {
          page: "products",
          selected: decodeURIComponent(id),
          notFound: false,
        };
    } catch {}
  }
  const page = (Object.entries(paths) as [Page, string][]).find(
    ([, v]) => v === path,
  )?.[0];
  return page
    ? { page, selected: page === "products" ? "" : selected, notFound: false }
    : { page: "overview", selected: "", notFound: true };
}
/** Every Rawatlogi page lives under this prefix; other apps own the rest of the site. */
export const BASE_PATH = "/rawatlogi";
export function routeHref(page: Page, productId = "", params: Record<string, string> = {}) {
  const href = localHref(page, productId, params);
  return BASE_PATH + (href.startsWith("/?") ? href.slice(1) : href === "/" ? "" : href);
}
export function parseRoute(pathname: string, search = ""): Route {
  if (pathname !== BASE_PATH && !pathname.startsWith(BASE_PATH + "/"))
    return { page: "overview", selected: "", notFound: true };
  return parseLocalRoute(pathname.slice(BASE_PATH.length) || "/", search);
}
