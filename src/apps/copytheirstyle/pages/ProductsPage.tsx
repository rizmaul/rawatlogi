import { ExternalLink, Pencil, PenLine, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { categories, marketplaces, type Product, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { rupiah } from "../lib";
import type { Workspace } from "../useWorkspace";
import { AskLLM, Empty, Link, PlatformBadge, StatusTag, Tag, Thumb } from "../components/ui";

export function ProductRow({ ws, record: p }: { ws: Workspace; record: RecordItem<Product> }) {
  const looks = ws.state.looks.filter((l) => l.data.pieces.some((x) => x.productId === p.id)).length;
  return (
    <Link to={{ page: "product", id: p.id }} go={ws.go} className="cts-row">
      <Thumb imageId={p.data.imageId} label={p.data.name} />
      <span className="cts-grow">
        <span className="cts-row-title">{p.data.name}</span>
        <span className="cts-row-sub">{[p.data.brand, p.data.variant, p.data.category].filter(Boolean).join(" · ")}</span>
      </span>
      <Tag tone="sage">{marketplaces[p.data.marketplace]}</Tag>
      <span className="cts-row-meta cts-hide-sm">{rupiah(p.data.price)}</span>
      <span className="cts-row-meta cts-hide-sm">{looks} looks</span>
      {!p.data.confirmed && <Tag tone="warn">To check</Tag>}
    </Link>
  );
}

export function ProductsPage({ ws }: { ws: Workspace }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const list = useMemo(
    () =>
      ws.state.products.filter(
        (p) =>
          (!category || p.data.category === category) &&
          `${p.data.name} ${p.data.brand} ${p.data.variant} ${p.data.colors} ${marketplaces[p.data.marketplace]}`.toLowerCase().includes(query.toLowerCase().trim()),
      ),
    [ws.state.products, query, category],
  );
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Catalogue</p>
          <h1>Products</h1>
        </div>
        <button className="cts-btn primary" onClick={() => ws.setProductModal({})}>
          <Plus size={16} /> Add product
        </button>
      </div>
      <div className="cts-toolbar">
        <label className="cts-search">
          <Search size={16} aria-hidden />
          <input aria-label="Search products" placeholder="Name, brand, colour or marketplace" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="cts-chips" role="group" aria-label="Filter by category">
          {["", ...categories].map((c) => (
            <button key={c || "all"} className={"cts-chip" + (category === c ? " on" : "")} onClick={() => setCategory(c)}>
              {c || "All"}
            </button>
          ))}
        </div>
      </div>
      {list.length ? (
        <div className="cts-list">
          {list.map((p) => (
            <ProductRow key={p.id} ws={ws} record={p} />
          ))}
        </div>
      ) : (
        <section className="cts-card">
          <Empty
            title={ws.state.products.length ? "No matching products" : "No products yet"}
            action={
              !ws.state.products.length && (
                <button className="cts-btn secondary" onClick={() => ws.setProductModal({})}>
                  <Plus size={15} /> Add your first product
                </button>
              )
            }
          >
            {ws.state.products.length ? "Try another search or category." : "Add clothes, pants, shoes and accessories from TikTok Shop, Shopee or any marketplace."}
          </Empty>
        </section>
      )}
    </>
  );
}

export function ProductPage({ ws, id }: { ws: Workspace; id: string }) {
  const p = ws.product(id);
  if (!p)
    return (
      <section className="cts-card">
        <Empty title="Product not found" action={<Link className="cts-btn secondary" to={{ page: "products" }} go={ws.go}>Back to products</Link>}>
          It may have been deleted.
        </Empty>
      </section>
    );
  const d = p.data;
  const looks = ws.state.looks.filter((l) => l.data.pieces.some((x) => x.productId === id));
  const posts = ws.state.posts.filter((x) => x.data.productIds.includes(id));
  const facts: [string, string][] = [
    ["Marketplace", marketplaces[d.marketplace]],
    ["Category", d.category],
    ["Variant", d.variant],
    ["Price", rupiah(d.price)],
    ["Colours", d.colors],
    ["Sizes", d.sizes],
    ["Material", d.material],
    ["Commission", d.commission === null ? "" : d.commission + "%"],
  ];
  return (
    <>
      <div className="cts-page-head">
        <div className="cts-row-inline">
          <Thumb imageId={d.imageId} label={d.name} size="lg" />
          <div>
            <p className="cts-eyebrow">{d.brand || "Product"}</p>
            <h1>{d.name}</h1>
            {d.confirmed ? <Tag tone="ok">Checked</Tag> : <Tag tone="warn">Check the listing before posting</Tag>}
          </div>
        </div>
        <div className="cts-actions">
          <button className="cts-btn secondary" onClick={() => ws.setProductModal({ record: p })}>
            <Pencil size={15} /> Edit
          </button>
          <AskLLM
            label="Ask LLM to write about it"
            text={`Use the copytheirstyle MCP: call get_writing_brief for product ${id} ("${d.name}"), write drafts for all five platforms following its guidelines and budgets, then call save_drafts with productId ${id}.`}
            notify={ws.setNotice}
            fail={ws.setError}
          />
          <Link className="cts-btn primary" to={{ page: "post", id: "new", productId: id }} go={ws.go}>
            <PenLine size={15} /> Write a post
          </Link>
        </div>
      </div>
      <div className="cts-split">
        <section className="cts-card">
          <h2>Details</h2>
          <dl className="cts-facts">
            {facts
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
          <p className="cts-links">
            <a href={d.affiliateUrl} target="_blank" rel="noopener noreferrer">
              Affiliate link <ExternalLink size={13} />
            </a>
            {d.listingUrl && (
              <a href={d.listingUrl} target="_blank" rel="noopener noreferrer">
                Listing <ExternalLink size={13} />
              </a>
            )}
          </p>
          {d.sellerClaims && (
            <>
              <h3>Seller claims · unverified</h3>
              <p className="cts-pre">{d.sellerClaims}</p>
            </>
          )}
          {d.notes && (
            <>
              <h3>Notes</h3>
              <p className="cts-pre">{d.notes}</p>
            </>
          )}
        </section>
        <section className="cts-card">
          <h2>In looks</h2>
          {looks.length ? (
            <ul className="cts-plain">
              {looks.map((l) => (
                <li key={l.id}>
                  <Link to={{ page: "look", id: l.id }} go={ws.go}>
                    {l.data.title}
                  </Link>{" "}
                  <span className="cts-muted">· {l.data.pieces.find((x) => x.productId === id)?.piece}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="cts-muted">Not linked to a look yet.</p>
          )}
          <h2 className="cts-gap">Posts</h2>
          {posts.length ? (
            <ul className="cts-plain">
              {posts.map((x) => (
                <li key={x.id} className="cts-row-inline">
                  <PlatformBadge platform={x.data.platform} />
                  <Link to={{ page: "post", id: x.id }} go={ws.go}>
                    {x.data.title}
                  </Link>
                  <StatusTag status={x.data.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="cts-muted">No posts yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
