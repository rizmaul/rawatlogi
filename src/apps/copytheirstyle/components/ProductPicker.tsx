// Pick one product by searching the catalogue on the server (/options/products), so a piece editor
// never needs the whole catalogue in the page.
import { Search, X } from "lucide-react";
import { useState } from "react";
import type { ProductOption } from "../../../../shared/copytheirstyle/views";
import { qs, rupiah } from "../lib";
import type { Workspace } from "../useWorkspace";
import { useDebounced, useView } from "../useView";
import { Thumb } from "./ui";

export function ProductPicker({
  ws,
  label,
  current,
  onPick,
}: {
  ws: Workspace;
  label: string;
  /** Text of the current choice, or "" for none. */
  current: string;
  /** null clears the choice. */
  onPick: (option: ProductOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const view = useView<ProductOption[]>(ws, open ? "/options/products" + qs({ q, limit: 12 }) : null);
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const pick = (option: ProductOption | null) => {
    onPick(option);
    close();
  };
  if (!open)
    return (
      <button type="button" className="cts-picker-current" aria-label={label} onClick={() => setOpen(true)}>
        <span className={current ? "" : "cts-muted"}>{current || "No product yet"}</span>
        <Search size={14} aria-hidden />
      </button>
    );
  return (
    <div className="cts-picker">
      <label className="cts-search">
        <Search size={16} aria-hidden />
        <input
          autoFocus
          aria-label={label}
          placeholder="Search products by name, brand or variant"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
            if (e.key === "Escape") close();
          }}
        />
        <button type="button" className="cts-search-clear" aria-label="Close search" onClick={close}>
          <X size={14} />
        </button>
      </label>
      <ul className="cts-picker-list" role="listbox" aria-label="Products">
        {current && (
          <li>
            <button type="button" onClick={() => pick(null)}>
              <span className="cts-muted">No product</span>
            </button>
          </li>
        )}
        {view.data?.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => pick(o)}>
              <Thumb imageId={o.imageId} label={o.name} size="sm" />
              <span className="cts-grow">
                {o.name}
                {o.variant ? ` (${o.variant})` : ""}
                {o.brandName && <span className="cts-muted"> · {o.brandName}</span>}
              </span>
              <span className="cts-muted">{o.price === null ? "" : rupiah(o.price)}</span>
            </button>
          </li>
        ))}
        {view.data && !view.data.length && <li className="cts-muted cts-picker-empty">No products match “{q}”.</li>}
        {!view.data && <li className="cts-muted cts-picker-empty">{view.error ?? "Searching…"}</li>}
      </ul>
    </div>
  );
}
