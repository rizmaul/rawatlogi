import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { aesthetics } from "../../../../shared/copytheirstyle/brand";
import type { LookTileRow, Page } from "../../../../shared/copytheirstyle/views";
import { qs } from "../lib";
import { useDebounced, useView } from "../useView";
import type { Workspace } from "../useWorkspace";
import { Empty, Link, Tag, Thumb } from "../components/ui";
import { Pagination, SearchInput, useServerPaged } from "../components/Pager";
import { Selectable, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

export function LookTile({ ws, look: l }: { ws: Workspace; look: LookTileRow }) {
  return (
    <Link to={{ page: "look", id: l.id }} go={ws.go} className="cts-tile">
      <Thumb imageId={l.photo} label={l.title} size="lg" />
      <span className="cts-tile-body">
        <span className="cts-row-title">{l.title}</span>
        <span className="cts-row-sub">{l.inspiration || "Inspiration not recorded"}</span>
        <span className="cts-tags">
          {l.aesthetic && <Tag tone="sage">{aesthetics[l.aesthetic].label}</Tag>}
          <Tag>
            {l.linked}/{l.pieces} pieces linked
          </Tag>
          {l.approved ? <Tag tone="ok">Approved</Tag> : <Tag tone="warn">Draft</Tag>}
        </span>
      </span>
    </Link>
  );
}

const PAGE_SIZE = 12;

export function LooksPage({ ws }: { ws: Workspace }) {
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [total, setTotal] = useState(0);
  const paged = useServerPaged(total, PAGE_SIZE, q);
  const view = useView<Page<LookTileRow>>(ws, "/tables/looks" + qs({ q, page: paged.current, pageSize: PAGE_SIZE }));
  const table = view.data;
  useEffect(() => setTotal(table?.total ?? 0), [table?.total]);
  const looks = table?.items ?? [];
  const selection = useSelection();
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Style references</p>
          <h1>Looks to copy</h1>
        </div>
        <Link className="cts-btn primary" to={{ page: "look", id: "new" }} go={ws.go}>
          <Plus size={16} /> New look
        </Link>
      </div>
      <div className="cts-toolbar">
        <SearchInput value={query} onChange={setQuery} label="Search looks" placeholder="Title, who wore it, occasion, piece" />
        <span className="cts-spacer" />
        {!!table?.all && <SelectToggle selection={selection} />}
      </div>
      <SelectionBar ws={ws} selection={selection} kind="look" shownIds={looks.map((l) => l.id)} />
      {!table ? (
        <p className="cts-muted">{view.error ?? "Loading looks…"}</p>
      ) : looks.length ? (
        <>
          <div className="cts-tiles">
            {looks.map((l) => (
              <Selectable key={l.id} selection={selection} id={l.id} label={l.title} tile>
                <LookTile ws={ws} look={l} />
              </Selectable>
            ))}
          </div>
          <Pagination paged={paged} label="Look pages" />
        </>
      ) : (
        <section className="cts-card">
          <Empty
            title={table.all ? "No matching looks" : "No looks yet"}
            action={
              !table.all && (
                <Link className="cts-btn secondary" to={{ page: "look", id: "new" }} go={ws.go}>
                  <Plus size={15} /> Save your first look
                </Link>
              )
            }
          >
            {table.all ? "Try another search." : "Save an outfit someone wore, describe it, then link each piece to a product from your catalogue."}
          </Empty>
        </section>
      )}
    </>
  );
}
