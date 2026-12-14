import { useEffect, useState } from "react";
import type { Product, RecordItem } from "../../../shared/copytheirstyle/model";
import { api, emptyState, href, parseRoute, type Route, type State } from "./lib";

const TITLES: Record<Route["page"], string> = {
  overview: "Studio",
  products: "Products",
  product: "Product",
  looks: "Looks",
  look: "Look",
  studio: "Sessions & posts",
  newSession: "New session",
  session: "Session",
  post: "Post",
  calendar: "Calendar",
  settings: "Settings",
  notFound: "Page not found",
};

export function useWorkspace() {
  const read = () => parseRoute(window.location.pathname, window.location.search);
  const [route, setRoute] = useState<Route>(read);
  const [state, setState] = useState<State>(emptyState);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [productModal, setProductModal] = useState<{ record?: RecordItem<Product> } | null>(null);

  async function refresh() {
    try {
      setState(await api<State>("/state"));
      setOnline(true);
    } catch (e) {
      setOnline(false);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 5000);
    const pop = () => setRoute(read());
    window.addEventListener("popstate", pop);
    return () => {
      clearInterval(id);
      window.removeEventListener("popstate", pop);
    };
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
  /** Run an API call that changes data, then reload the state. Errors show in the banner and are re-thrown. */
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
  const product = (id: string) => state.products.find((p) => p.id === id);
  const look = (id: string) => state.looks.find((l) => l.id === id);

  return {
    route,
    go,
    state,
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
    product,
    look,
    productModal,
    setProductModal,
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
