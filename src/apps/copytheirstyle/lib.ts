// API client, routes and formatters for Copy Their Style. Talks only to /api/copytheirstyle.

export const API_BASE = "/api/copytheirstyle";
export const BASE_PATH = "/copytheirstyle";

/** An API error with its HTTP status (404 = the record does not exist). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
/** "?a=1&b=2" from the non-empty values, or "". */
export function qs(params: Record<string, string | number | null | undefined>) {
  const s = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== "" && v !== null && v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  ).toString();
  return s ? "?" + s : "";
}

export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const r = await fetch(API_BASE + path, {
    method: method || (body !== undefined ? "POST" : "GET"),
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const value: any = await r.json().catch(() => ({ error: "The API returned an invalid response" }));
  if (!r.ok) throw new ApiError(value.error || "Request failed", r.status);
  return value as T;
}
export async function uploadImage(file: File): Promise<string> {
  const r = await fetch(API_BASE + "/images", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
  const value: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(value.error || "Upload failed");
  return value.id;
}
export const imageUrl = (id: string) => API_BASE + "/images/" + encodeURIComponent(id);

// ---- Routes ----
export type Route =
  | { page: "overview" }
  | { page: "products" }
  | { page: "product"; id: string }
  | { page: "brands" }
  | { page: "brand"; id: string }
  | { page: "looks" }
  | { page: "look"; id: string }
  | { page: "studio" }
  | { page: "post"; id: string; lookId?: string; productId?: string; date?: string; images?: string[] }
  | { page: "calendar" }
  | { page: "settings" }
  | { page: "notFound" };

export function href(route: Route): string {
  const q = (params: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
    return s ? "?" + s : "";
  };
  const enc = encodeURIComponent;
  switch (route.page) {
    case "overview":
    case "notFound":
      return BASE_PATH;
    case "product":
      return `${BASE_PATH}/products/${enc(route.id)}`;
    case "look":
      return `${BASE_PATH}/looks/${enc(route.id)}`;
    case "brand":
      return `${BASE_PATH}/brands/${enc(route.id)}`;
    case "post":
      return `${BASE_PATH}/posts/${enc(route.id)}` + q({ look: route.lookId, product: route.productId, date: route.date, images: route.images?.join(",") });
    default:
      return `${BASE_PATH}/${route.page}`;
  }
}
export function parseRoute(pathname: string, search = ""): Route {
  if (pathname !== BASE_PATH && !pathname.startsWith(BASE_PATH + "/")) return { page: "notFound" };
  const path = pathname.slice(BASE_PATH.length).replace(/\/+$/, "") || "/";
  const query = new URLSearchParams(search);
  const parts = path.split("/").filter(Boolean);
  let id = "";
  try {
    id = parts[1] ? decodeURIComponent(parts[1]) : "";
  } catch {
    return { page: "notFound" };
  }
  if (path === "/") return { page: "overview" };
  if (parts.length === 1 && ["products", "brands", "looks", "studio", "calendar", "settings"].includes(parts[0]))
    return { page: parts[0] } as Route;
  if (parts.length === 2 && parts[0] === "products") return { page: "product", id };
  if (parts.length === 2 && parts[0] === "looks") return { page: "look", id };
  if (parts.length === 2 && parts[0] === "brands") return { page: "brand", id };
  if (parts.length === 2 && parts[0] === "posts")
    return {
      page: "post",
      id,
      lookId: query.get("look") || "",
      productId: query.get("product") || "",
      date: query.get("date") || "",
      images: (query.get("images") || "").split(",").filter((v) => /^[0-9a-f-]{36}$/i.test(v)),
    };
  return { page: "notFound" };
}

// ---- Formatters (Asia/Jakarta) ----
export const rupiah = (n: number | null) =>
  n === null ? "Price not recorded" : new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
export const dateTime = (v: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(v));
export const shortDate = (v: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" }).format(new Date(v));
export const time = (v: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(new Date(v));
