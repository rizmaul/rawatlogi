import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Pagination, SearchBar, usePaged } from "../components/Pager";
import { matchesQuery } from "../lib/catalog";
import type { Workspace } from "../hooks/useWorkspace";
import { PageHead } from "../components/ui";

type DateField = "createdAt" | "scheduledAt" | "publishedAt";
const DATE_FIELDS: Record<DateField, string> = { createdAt: "Created", scheduledAt: "Scheduled", publishedAt: "Published" };
/** The calendar day (YYYY-MM-DD) of a timestamp in Asia/Jakarta, matching the WIB calendar. */
const jakartaDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(iso));

export function StudioPage({ workspace }: { workspace: Workspace }) {
  const {
    selected,
    setSelected,
    state,
    newPost,
    postsFiltered,
    postCard,
  } = workspace;
  const [field, setField] = useState<DateField>("createdAt");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const ranged = from || to;
  const searched = postsFiltered.filter((p) =>
    matchesQuery(query, [p.data.title, ...p.data.segments, p.data.status, p.data.platform, state.products.find((x) => x.id === p.data.productId)?.data.name]),
  );
  const shown = ranged
    ? searched.filter((p) => {
        const value = field === "createdAt" ? p.createdAt : p.data[field];
        if (!value) return false;
        const day = jakartaDay(value);
        return (!from || day >= from) && (!to || day <= to);
      })
    : searched;
  const posts = usePaged(shown, 10, `${selected}|${field}|${from}|${to}|${query}`);
  return (
    <>
      <PageHead eyebrow="Writing" title="Drafts & posts" lede="Claude writes drafts over MCP; you review, approve and schedule them here.">
        <button className="primary" disabled={!state.products.length} onClick={() => newPost()}>
          <Plus size={16} /> Write manually
        </button>
      </PageHead>
      <div className="section-title">
        <h2>
          Posts <span className="count">{shown.length}</span>
        </h2>
        {selected && (
          <button className="text-btn" onClick={() => setSelected("")}>
            Show all products
          </button>
        )}
      </div>
      <div className="toolbar">
        <SearchBar value={query} onSearch={setQuery} label="Search posts" placeholder="Title, text, product or status" />
      </div>
      <div className="toolbar date-filter" role="group" aria-label="Filter posts by date">
        <label>
          <span>Date</span>
          <select value={field} onChange={(e) => setField(e.target.value as DateField)}>
            {Object.entries(DATE_FIELDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>From</span>
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span>To</span>
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        {ranged && (
          <button
            className="text-btn"
            onClick={() => {
              setFrom("");
              setTo("");
            }}
          >
            <X size={14} /> Clear dates
          </button>
        )}
        <span className="muted date-filter-note">Dates are WIB (Asia/Jakarta).</span>
      </div>
      {shown.length ? (
        <div className="data-list">{posts.items.map(postCard)}</div>
      ) : (
        <p className="muted">
          {query || ranged
            ? "No posts match these filters."
            : "No drafts yet."}
        </p>
      )}
      <Pagination {...posts} label="Post pages" />
    </>
  );
}
