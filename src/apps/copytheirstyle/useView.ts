// Loads the data of one page from its own endpoint (/tables/…, /details/…, /calendar…).
// Reloads when the path changes and after every change in the workspace (ws.version).
import { useEffect, useState } from "react";
import { api, ApiError } from "./lib";
import type { Workspace } from "./useWorkspace";

export function useView<T>(ws: Workspace, path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string; status?: number }>({ path: null });
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path)
      .then((data) => live && setState({ path, data }))
      .catch((e) => live && setState((s) => ({ path, data: s.path === path ? s.data : undefined, error: (e as Error).message, status: (e as ApiError).status })));
    return () => {
      live = false;
    };
  }, [path, ws.version]);
  return {
    /** The latest data; while another page or filter loads, the previous result stays shown. */
    data: state.data,
    /** True until the first result for this path arrives. */
    loading: !!path && state.path !== path,
    error: state.path === path ? state.error : undefined,
    notFound: state.path === path && state.status === 404,
  };
}

/** The value, once it has stopped changing for `ms` (for search boxes). */
export function useDebounced<T>(value: T, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}
