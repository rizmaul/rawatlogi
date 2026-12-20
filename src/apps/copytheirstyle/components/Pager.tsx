// Search and pagination for Copy Their Style lists. Tables page on the server (useServerPaged);
// short related lists on detail pages page in the browser (usePaged, PagedList).
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

/** True when every word of the query appears somewhere in the given texts (case-insensitive). */
export function matchesQuery(query: string, parts: (string | number | null | undefined)[]) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = parts
    .filter((p) => p !== null && p !== undefined && p !== "")
    .join(" ")
    .toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/** Slices `items` into pages. Changing `resetKey` (e.g. the search text) returns to page 1. */
export function usePaged<T>(items: T[], pageSize: number, resetKey: unknown = "") {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const total = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), total);
  return {
    items: items.slice((current - 1) * pageSize, current * pageSize),
    current,
    total,
    count: items.length,
    first: items.length ? (current - 1) * pageSize + 1 : 0,
    last: Math.min(current * pageSize, items.length),
    setPage,
  };
}
type Paged = Omit<ReturnType<typeof usePaged<unknown>>, "items">;

/**
 * Page state for a table the server pages: pass the total from the last response. Changing
 * `resetKey` (search text, filters) returns to page 1. Feed `current` and `pageSize` to the request.
 */
export function useServerPaged(total: number, pageSize: number, resetKey: unknown = "") {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.max(1, page);
  // A delete can leave the last page empty: step back once the new total is known.
  useEffect(() => {
    if (total > 0 && page > pages) setPage(pages);
  }, [total, page, pages]);
  return {
    current,
    total: pages,
    count: total,
    pageSize,
    first: total ? (current - 1) * pageSize + 1 : 0,
    last: Math.min(current * pageSize, total),
    setPage,
  };
}

/** Page controls; hidden when everything fits on one page. */
export function Pagination({ paged, label }: { paged: Paged; label: string }) {
  const { current, total, count, first, last, setPage } = paged;
  if (total <= 1) return null;
  const start = total <= 7 ? 1 : Math.max(1, Math.min(current - 3, total - 6));
  const go = (n: number) => setPage(Math.min(Math.max(1, n), total));
  return (
    <nav className="cts-pager" aria-label={label}>
      <span className="cts-muted">
        {first}–{last} of {count}
      </span>
      <span className="cts-pager-buttons">
        <button type="button" className="cts-icon-btn" aria-label="Previous page" disabled={current <= 1} onClick={() => go(current - 1)}>
          <ChevronLeft size={16} />
        </button>
        {Array.from({ length: Math.min(total, 7) }, (_, i) => start + i).map((n) => (
          <button
            type="button"
            key={n}
            className={"cts-page" + (n === current ? " on" : "")}
            aria-label={"Page " + n}
            aria-current={n === current ? "page" : undefined}
            onClick={() => go(n)}
          >
            {n}
          </button>
        ))}
        <button type="button" className="cts-icon-btn" aria-label="Next page" disabled={current >= total} onClick={() => go(current + 1)}>
          <ChevronRight size={16} />
        </button>
      </span>
    </nav>
  );
}

/** Live search box (filters as you type). Enter never submits a surrounding form. */
export function SearchInput({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <label className="cts-search">
      <Search size={16} aria-hidden />
      <input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      />
      {value && (
        <button type="button" className="cts-search-clear" aria-label="Clear search" onClick={() => onChange("")}>
          <X size={14} />
        </button>
      )}
    </label>
  );
}

/**
 * A short related-records list on a detail page, with search and pages.
 * The search box appears once the list is longer than one page.
 */
export function PagedList<T>({
  items,
  render,
  searchText,
  label,
  empty,
  pageSize = 5,
}: {
  items: T[];
  render: (item: T) => ReactNode;
  searchText: (item: T) => (string | number | null | undefined)[];
  label: string;
  empty: ReactNode;
  pageSize?: number;
}) {
  const [query, setQuery] = useState("");
  const shown = items.filter((item) => matchesQuery(query, searchText(item)));
  const paged = usePaged(shown, pageSize, query);
  if (!items.length) return <>{empty}</>;
  return (
    <div className="cts-paged-list">
      {items.length > pageSize && <SearchInput value={query} onChange={setQuery} label={"Search " + label} placeholder="Search…" />}
      {shown.length ? <ul className="cts-plain">{paged.items.map(render)}</ul> : <p className="cts-muted">Nothing matches “{query}”.</p>}
      <Pagination paged={paged} label={label + " pages"} />
    </div>
  );
}
