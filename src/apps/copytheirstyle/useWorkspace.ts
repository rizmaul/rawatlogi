import { useEffect, useState } from "react";
import type { Brand, Product, RecordItem } from "../../../shared/copytheirstyle/model";
import type { Summary } from "../../../shared/copytheirstyle/views";
import { api, href, parseRoute, type Route } from "./lib";

const TITLES: Record<Route["page"], string> = {
  overview: "Studio",
  products: "Products",
  product: "Product",
  brands: "Brands",
  brand: "Brand",
  looks: "Looks",
  look: "Look",
  studio: "Posts",
  post: "Post",
  calendar: "Calendar",
  settings: "Settings",
  notFound: "Page not found",
};

export function useWorkspace() {
  const read = () => parseRoute(window.location.pathname, window.location.search);
  const [route, setRoute] = useState<Route>(read);
  // Pages load their own data (see useView). The workspace keeps only the brand list, which is small
  // and used for names and pickers everywhere, and the summary counts for the navigation.
  const [brands, setBrands] = useState<RecordItem<Brand>[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  // Bumped after every change and on Refresh; every open view reloads when it changes.
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [productModal, setProductModal] = useState<{ record?: RecordItem<Product>; brandId?: string } | null>(null);
  const [brandModal, setBrandModal] = useState<{ record?: RecordItem<Brand>; products?: number } | null>(null);

  async function refresh() {
    setVersion((v) => v + 1);
    try {
      const [nextBrands, nextSummary] = await Promise.all([api<RecordItem<Brand>[]>("/brands"), api<Summary>("/summary")]);
      setBrands(nextBrands);
      setSummary(nextSummary);
      setOnline(true);
    } catch (e) {
      setOnline(false);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  // Load once on open; after that data reloads only after a change or when Refresh is pressed.
  useEffect(() => {
    refresh();
    const pop = () => setRoute(read());
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    document.title = TITLES[route.page] + " — Copy Their Style";
  }, [route.page]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  function go(next: Route) {
    const target = href(next);
    if (window.location.pathname + window.location.search !== target) window.history.pushState(null, "", target);
    setRoute(read());
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  /** Run an API call that changes data, then reload the open views. Errors show in the banner and are re-thrown. */
  async function mutate<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
    setBusy(true);
    setError("");
    try {
      const result = await api<T>(path, body, method);
      await refresh();
      return result;
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setBusy(false);
    }
  }
  async function save<T>(kind: "product" | "look" | "post", data: T, record?: RecordItem<T>) {
    const result = await mutate<RecordItem<T>>(
      `/records/${kind}${record ? "/" + record.id : ""}`,
      record ? { version: record.version, data } : data,
      record ? "PUT" : "POST",
    );
    setNotice("Saved");
    return result;
  }
  async function remove(kind: "product" | "look" | "post", id: string) {
    if (!confirm(`Delete this ${kind}? This cannot be undone.`)) return false;
    await mutate(`/records/${kind}/${id}`, undefined, "DELETE");
    setNotice(`${kind[0].toUpperCase() + kind.slice(1)} deleted`);
    return true;
  }
  /**
   * Delete brands, products, looks and posts in one request (POST /delete). Asks first. Refused
   * items (published posts, records still in use) are kept and listed in the error banner.
   */
  async function bulkDelete(items: { kind: DeleteKind; id: string }[], question?: string): Promise<BulkDeleteResult | null> {
    if (!items.length) return null;
    const counts = (["post", "look", "product", "brand"] as const)
      .map((k) => [k, items.filter((i) => i.kind === k).length] as const)
      .filter(([, n]) => n)
      .map(([k, n]) => `${n} ${k}${n === 1 ? "" : "s"}`);
    if (!confirm(question ?? `Delete ${counts.join(", ")}? This cannot be undone.`)) return null;
    const result = await mutate<BulkDeleteResult>("/delete", { items });
    const one = items.length === 1;
    if (result.deleted.length) setNotice(one ? `${items[0].kind[0].toUpperCase() + items[0].kind.slice(1)} deleted` : `Deleted ${result.deleted.length} of ${items.length}`);
    if (result.refused.length)
      setError(
        (one ? "Not deleted: " : `${result.refused.length} not deleted: `) +
          result.refused.map((r) => (r.name ? `"${r.name}": ` : "") + r.reason).join(" · "),
      );
    return result;
  }
  /** Brands have their own table and API (/brands), not the generic /records routes. */
  async function saveBrand(data: Brand, record?: RecordItem<Brand>) {
    const result = await mutate<RecordItem<Brand>>(
      `/brands${record ? "/" + encodeURIComponent(record.id) : ""}`,
      record ? { version: record.version, data } : data,
      record ? "PUT" : "POST",
    );
    setNotice("Brand saved");
    return result;
  }
  async function removeBrand(id: string) {
    if (!confirm("Delete this brand? This cannot be undone.")) return false;
    await mutate(`/brands/${encodeURIComponent(id)}`, undefined, "DELETE");
    setNotice("Brand deleted");
    return true;
  }
  // Products whose card the background pass (ProductCardSync) should check and draw if needed.
  const [cardQueue, setCardQueue] = useState<RecordItem<Product>[]>([]);
  const drawCards = (records: RecordItem<Product>[]) => records.length && setCardQueue((q) => [...q, ...records]);
  const brand = (id: string) => (id ? brands.find((b) => b.id === id) : undefined);
  /** The brand name of a product, or "" when none is linked. */
  const brandName = (p: RecordItem<Product> | Product) => brand(("data" in p ? p.data : p).brandId)?.data.name ?? "";

  return {
    route,
    go,
    brands,
    summary,
    version,
    loading,
    online,
    error,
    setError,
    notice,
    setNotice,
    busy,
    refresh,
    mutate,
    save,
    remove,
    bulkDelete,
    brand,
    brandName,
    saveBrand,
    removeBrand,
    cardQueue,
    setCardQueue,
    drawCards,
    productModal,
    setProductModal,
    brandModal,
    setBrandModal,
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;

export type DeleteKind = "brand" | "product" | "look" | "post";
export type BulkDeleteResult = {
  deleted: { kind: DeleteKind; id: string; name: string }[];
  refused: { kind: DeleteKind; id: string; name: string; reason: string }[];
};
