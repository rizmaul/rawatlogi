import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { aesthetics } from "../../../../shared/copytheirstyle/brand";
import type { Workspace } from "../useWorkspace";
import { Empty, Link, Tag, Thumb } from "../components/ui";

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
  const looks = ws.state.looks.filter((l) => `${l.data.title} ${l.data.inspiration} ${l.data.occasion}`.toLowerCase().includes(query.toLowerCase().trim()));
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
        <label className="cts-search">
          <Search size={16} aria-hidden />
          <input aria-label="Search looks" placeholder="Title, who wore it, occasion" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {looks.length ? (
        <div className="cts-tiles">
          {looks.map((l) => (
            <LookTile key={l.id} ws={ws} id={l.id} />
          ))}
        </div>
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
