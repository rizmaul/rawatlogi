import { ExternalLink, Pencil, PenLine, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { categories, marketplaces, type Product, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { rupiah } from "../lib";
import type { Workspace } from "../useWorkspace";
import { AskLLM, Empty, Link, PlatformBadge, StatusTag, Tag, Thumb } from "../components/ui";
import { ProductCardPanel } from "../components/ProductCards";
import { ProductPhotos } from "../components/ProductPhotos";
import { matchesQuery, PagedList, Pagination, SearchInput, usePaged } from "../components/Pager";

export function ProductRow({ ws, record: p }: { ws: Workspace; record: RecordItem<Product> }) {
  const looks = ws.state.looks.filter((l) => l.data.pieces.some((x) => x.productId === p.id)).length;
  return (
    <Link to={{ page: "product", id: p.id }} go={ws.go} className="cts-row">
      <Thumb imageId={p.data.imageId} label={p.data.name} />
      <span className="cts-grow">
        <span className="cts-row-title">{p.data.name}</span>
        <span className="cts-row-sub">{[ws.brandName(p), p.data.variant, p.data.category].filter(Boolean).join(" · ")}</span>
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
  // "" = all brands, "none" = products without a brand, otherwise a brand ID.
  const [brand, setBrand] = useState("");
  const list = useMemo(
    () =>
      ws.state.products.filter(
        (p) =>
          (!category || p.data.category === category) &&
          (!brand || (brand === "none" ? !p.data.brandId : p.data.brandId === brand)) &&
          matchesQuery(query, [p.data.name, ws.brandName(p), p.data.variant, p.data.colors, p.data.category, marketplaces[p.data.marketplace]]),
      ),
    [ws.state, query, category, brand],
  );
  const paged = usePaged(list, 15, `${query}|${category}|${brand}`);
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
        <SearchInput value={query} onChange={setQuery} label="Search products" placeholder="Name, brand, colour or marketplace" />
        <select className="cts-select" aria-label="Filter by brand" value={brand} onChange={(e) => setBrand(e.target.value)}>
          <option value="">All brands</option>
          {ws.state.brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.data.name}
            </option>
          ))}
          <option value="none">No brand</option>
        </select>
        <div className="cts-chips" role="group" aria-label="Filter by category">
          {["", ...categories].map((c) => (
            <button key={c || "all"} className={"cts-chip" + (category === c ? " on" : "")} onClick={() => setCategory(c)}>
              {c || "All"}
            </button>
          ))}
        </div>
      </div>
      {list.length ? (
        <>
          <div className="cts-list">
            {paged.items.map((p) => (
              <ProductRow key={p.id} ws={ws} record={p} />
            ))}
          </div>
          <Pagination paged={paged} label="Product pages" />
        </>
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
  const brand = ws.brand(d.brandId);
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
            <p className="cts-eyebrow">
              {brand ? (
                <Link to={{ page: "brand", id: brand.id }} go={ws.go}>
                  {brand.data.name}
                </Link>
              ) : (
                "Product · no brand"
              )}
            </p>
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
          {d.description && (
            <>
              <h3>Description</h3>
              <p className="cts-pre">{d.description}</p>
            </>
          )}
          {d.shortDescription && (
            <>
              <h3>Short description · on the card</h3>
              <p className="cts-pre">{d.shortDescription}</p>
            </>
          )}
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
          <PagedList
            items={looks}
            label="looks"
            searchText={(l) => [l.data.title, l.data.inspiration, l.data.pieces.find((x) => x.productId === id)?.piece]}
            empty={<p className="cts-muted">Not linked to a look yet.</p>}
            render={(l) => (
              <li key={l.id}>
                <Link to={{ page: "look", id: l.id }} go={ws.go}>
                  {l.data.title}
                </Link>{" "}
                <span className="cts-muted">· {l.data.pieces.find((x) => x.productId === id)?.piece}</span>
              </li>
            )}
          />
          <h2 className="cts-gap">Posts</h2>
          <PagedList
            items={posts}
            label="posts"
            searchText={(x) => [x.data.title, x.data.platform, x.data.status, ...x.data.segments]}
            empty={<p className="cts-muted">No posts yet.</p>}
            render={(x) => (
              <li key={x.id} className="cts-row-inline">
                <PlatformBadge platform={x.data.platform} />
                <Link to={{ page: "post", id: x.id }} go={ws.go}>
                  {x.data.title}
                </Link>
                <StatusTag status={x.data.status} />
              </li>
            )}
          />
        </section>
      </div>
      <ProductPhotos key={p.id} ws={ws} record={p} />
      <ProductCardPanel ws={ws} record={p} />
    </>
  );
}
