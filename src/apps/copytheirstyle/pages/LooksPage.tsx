import { Plus } from "lucide-react";
import { useState } from "react";
import { aesthetics } from "../../../../shared/copytheirstyle/brand";
import type { Workspace } from "../useWorkspace";
import { Empty, Link, Tag, Thumb } from "../components/ui";
import { matchesQuery, Pagination, SearchInput, usePaged } from "../components/Pager";
import { Selectable, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

export function LookTile({ ws, id }: { ws: Workspace; id: string }) {
  const l = ws.look(id)!;
  const linked = l.data.pieces.filter((p) => p.productId);
  const photo = l.data.imageId ?? ws.product(linked[0]?.productId ?? "")?.data.imageId ?? null;
  return (
    <Link to={{ page: "look", id }} go={ws.go} className="cts-tile">
      <Thumb imageId={photo} label={l.data.title} size="lg" />
      <span className="cts-tile-body">
        <span className="cts-row-title">{l.data.title}</span>
        <span className="cts-row-sub">{l.data.inspiration || "Inspiration not recorded"}</span>
        <span className="cts-tags">
          {l.data.aesthetic && <Tag tone="sage">{aesthetics[l.data.aesthetic].label}</Tag>}
          <Tag>
            {linked.length}/{l.data.pieces.length} pieces linked
          </Tag>
          {l.data.approved ? <Tag tone="ok">Approved</Tag> : <Tag tone="warn">Draft</Tag>}
        </span>
      </span>
    </Link>
  );
}

export function LooksPage({ ws }: { ws: Workspace }) {
  const [query, setQuery] = useState("");
  const looks = ws.state.looks.filter((l) =>
    matchesQuery(query, [l.data.title, l.data.inspiration, l.data.occasion, l.data.description, ...l.data.pieces.map((p) => p.piece)]),
  );
  const paged = usePaged(looks, 12, query);
  const selection = useSelection(ws.state.looks.map((l) => l.id));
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
        {ws.state.looks.length > 0 && <SelectToggle selection={selection} />}
      </div>
      <SelectionBar ws={ws} selection={selection} kind="look" shownIds={looks.map((l) => l.id)} />
      {looks.length ? (
        <>
          <div className="cts-tiles">
            {paged.items.map((l) => (
              <Selectable key={l.id} selection={selection} id={l.id} label={l.data.title} tile>
                <LookTile ws={ws} id={l.id} />
              </Selectable>
            ))}
          </div>
          <Pagination paged={paged} label="Look pages" />
        </>
      ) : (
        <section className="cts-card">
          <Empty
            title={ws.state.looks.length ? "No matching looks" : "No looks yet"}
            action={
              !ws.state.looks.length && (
                <Link className="cts-btn secondary" to={{ page: "look", id: "new" }} go={ws.go}>
                  <Plus size={15} /> Save your first look
                </Link>
              )
            }
          >
            {ws.state.looks.length ? "Try another search." : "Save an outfit someone wore, describe it, then link each piece to a product from your catalogue."}
          </Empty>
        </section>
      )}
    </>
  );
}
