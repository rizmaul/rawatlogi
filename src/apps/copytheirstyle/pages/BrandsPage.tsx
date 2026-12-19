import { ExternalLink, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { brandOrigins, marketplaces, priceTiers, type Brand, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { rupiah } from "../lib";
import type { Workspace } from "../useWorkspace";
import { Empty, Link, Tag, Thumb } from "../components/ui";
import { matchesQuery, PagedList, Pagination, SearchInput, usePaged } from "../components/Pager";
import { DeleteButton, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

/** Products and looks that a brand reaches through its products. */
function brandUsage(ws: Workspace, brandId: string) {
  const products = ws.state.products.filter((p) => p.data.brandId === brandId);
  const ids = new Set(products.map((p) => p.id));
  const looks = ws.state.looks.filter((l) => l.data.pieces.some((x) => ids.has(x.productId)));
  const prices = products.map((p) => p.data.price).filter((v): v is number => v !== null);
  return { products, looks, minPrice: prices.length ? Math.min(...prices) : null, maxPrice: prices.length ? Math.max(...prices) : null };
}
const priceRange = (min: number | null, max: number | null) =>
  min === null ? "–" : min === max ? rupiah(min) : `${rupiah(min)} – ${rupiah(max)}`;
const instagramUrl = (h: string) => `https://www.instagram.com/${encodeURIComponent(h)}/`;
const tiktokUrl = (h: string) => `https://www.tiktok.com/@${encodeURIComponent(h)}`;

function BrandLinks({ data }: { data: Brand }) {
  const links: [string, string][] = [
    data.instagram ? ["Instagram", instagramUrl(data.instagram)] : null,
    data.tiktok ? ["TikTok", tiktokUrl(data.tiktok)] : null,
    data.website ? ["Website", data.website] : null,
    data.officialStore ? ["Official store", data.officialStore] : null,
  ].filter((x): x is [string, string] => !!x);
  if (!links.length) return null;
  return (
    <p className="cts-links">
      {links.map(([label, url]) => (
        <a key={label} href={url} target="_blank" rel="noopener noreferrer">
          {label} <ExternalLink size={13} />
        </a>
      ))}
    </p>
  );
}

export function BrandsPage({ ws }: { ws: Workspace }) {
  const [query, setQuery] = useState("");
  const [origin, setOrigin] = useState("");
  const rows = useMemo(
    () =>
      ws.state.brands
        .filter(
          (b) =>
            (!origin || b.data.origin === origin) &&
            matchesQuery(query, [b.data.name, b.data.instagram, b.data.tiktok, b.data.description, b.data.priceTier ? priceTiers[b.data.priceTier] : ""]),
        )
        .map((b) => ({ brand: b, ...brandUsage(ws, b.id) })),
    [ws.state, query, origin],
  );
  const paged = usePaged(rows, 15, `${query}|${origin}`);
  const selection = useSelection(ws.state.brands.map((b) => b.id));
  const unbranded = ws.state.products.filter((p) => !p.data.brandId).length;
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Catalogue</p>
          <h1>Brands</h1>
          <p className="cts-muted">Every product links to one brand. Open a brand to see its products and looks.</p>
        </div>
        <button className="cts-btn primary" onClick={() => ws.setBrandModal({})}>
          <Plus size={16} /> Add brand
        </button>
      </div>
      <div className="cts-toolbar">
        <SearchInput value={query} onChange={setQuery} label="Search brands" placeholder="Name, social handle or tier" />
        <div className="cts-chips" role="group" aria-label="Filter by origin">
          {["", ...Object.keys(brandOrigins)].map((o) => (
            <button key={o || "all"} className={"cts-chip" + (origin === o ? " on" : "")} onClick={() => setOrigin(o)}>
              {o ? brandOrigins[o as keyof typeof brandOrigins] : "All"}
            </button>
          ))}
        </div>
        <span className="cts-spacer" />
        {ws.state.brands.length > 0 && <SelectToggle selection={selection} />}
      </div>
      <SelectionBar ws={ws} selection={selection} kind="brand" shownIds={rows.map((r) => r.brand.id)} />
      {rows.length ? (
        <section className="cts-card cts-table-card">
          <div className="cts-table-wrap">
            <table className="cts-table cts-brand-table">
              <thead>
                <tr>
                  {selection.on && (
                    <th scope="col" className="cts-select-col">
                      <span className="cts-sr">Select</span>
                    </th>
                  )}
                  <th scope="col">Brand</th>
                  <th scope="col">Origin</th>
                  <th scope="col">Price tier</th>
                  <th scope="col" className="num">Products</th>
                  <th scope="col" className="num cts-hide-sm">Looks</th>
                  <th scope="col" className="cts-hide-sm">Price range</th>
                </tr>
              </thead>
              <tbody>
                {paged.items.map(({ brand: b, products, looks, minPrice, maxPrice }) => (
                  <tr
                    key={b.id}
                    className={selection.on && selection.has(b.id) ? "on" : undefined}
                    onClickCapture={(e) => {
                      if (!selection.on || (e.target as HTMLElement).closest("input")) return;
                      e.preventDefault();
                      e.stopPropagation();
                      selection.toggle(b.id);
                    }}
                    onClick={() => ws.go({ page: "brand", id: b.id })}
                  >
                    {selection.on && (
                      <td className="cts-select-col">
                        <input
                          type="checkbox"
                          className="cts-select-box"
                          checked={selection.has(b.id)}
                          onChange={() => selection.toggle(b.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${b.data.name}`}
                        />
                      </td>
                    )}
                    <th scope="row">
                      <span className="cts-row-inline">
                        <Thumb imageId={b.data.logoImageId} label={b.data.name} size="sm" />
                        <Link to={{ page: "brand", id: b.id }} go={ws.go} onClick={(e) => e.stopPropagation()}>
                          {b.data.name}
                        </Link>
                      </span>
                    </th>
                    <td>{b.data.origin ? brandOrigins[b.data.origin] : <span className="cts-muted">–</span>}</td>
                    <td>{b.data.priceTier ? <Tag tone="sage">{priceTiers[b.data.priceTier]}</Tag> : <span className="cts-muted">–</span>}</td>
                    <td className="num">{products.length}</td>
                    <td className="num cts-hide-sm">{looks.length}</td>
                    <td className="cts-hide-sm">{priceRange(minPrice, maxPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination paged={paged} label="Brand pages" />
        </section>
      ) : (
        <section className="cts-card">
          <Empty
            title={ws.state.brands.length ? "No matching brands" : "No brands yet"}
            action={
              !ws.state.brands.length && (
                <button className="cts-btn secondary" onClick={() => ws.setBrandModal({})}>
                  <Plus size={15} /> Add your first brand
                </button>
              )
            }
          >
            {ws.state.brands.length ? "Try another search or origin." : "Add the brands you promote, then link each product to its brand."}
          </Empty>
        </section>
      )}
      {unbranded > 0 && (
        <p className="cts-muted cts-gap">
          {unbranded} product{unbranded === 1 ? " has" : "s have"} no brand yet. Edit {unbranded === 1 ? "it" : "them"} in{" "}
          <Link to={{ page: "products" }} go={ws.go}>
            Products
          </Link>{" "}
          to choose one.
        </p>
      )}
    </>
  );
}

export function BrandPage({ ws, id }: { ws: Workspace; id: string }) {
  const b = ws.brand(id);
  const [query, setQuery] = useState("");
  const allProducts = ws.state.products.filter((p) => p.data.brandId === id);
  const productRows = allProducts.filter((p) =>
    matchesQuery(query, [p.data.name, p.data.variant, p.data.category, p.data.colors, marketplaces[p.data.marketplace]]),
  );
  const productPage = usePaged(productRows, 10, `${id}|${query}`);
  if (!b)
    return (
      <section className="cts-card">
        <Empty title="Brand not found" action={<Link className="cts-btn secondary" to={{ page: "brands" }} go={ws.go}>Back to brands</Link>}>
          It may have been deleted.
        </Empty>
      </section>
    );
  const d = b.data;
  const { products, looks, minPrice, maxPrice } = brandUsage(ws, id);
  const facts: [string, string][] = [
    ["Origin", d.origin ? brandOrigins[d.origin] : ""],
    ["Price tier", d.priceTier ? priceTiers[d.priceTier] : ""],
    ["Price range", minPrice === null ? "" : priceRange(minPrice, maxPrice)],
    ["Instagram", d.instagram ? "@" + d.instagram : ""],
    ["TikTok", d.tiktok ? "@" + d.tiktok : ""],
  ];
  return (
    <>
      <div className="cts-page-head">
        <div className="cts-row-inline">
          <Thumb imageId={d.logoImageId} label={d.name} size="lg" />
          <div>
            <p className="cts-eyebrow">Brand</p>
            <h1>{d.name}</h1>
            <p className="cts-muted">
              {products.length} product{products.length === 1 ? "" : "s"} · {looks.length} look{looks.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        <div className="cts-actions">
          <button className="cts-btn secondary" onClick={() => ws.setBrandModal({ record: b })}>
            <Pencil size={15} /> Edit
          </button>
          <DeleteButton
            ws={ws}
            kind="brand"
            id={id}
            name={d.name}
            done={() => ws.go({ page: "brands" })}
            disabled={products.length > 0}
            title={products.length ? "Move or delete this brand's products first" : undefined}
          />
          <button className="cts-btn primary" onClick={() => ws.setProductModal({ brandId: id })}>
            <Plus size={15} /> Add product
          </button>
        </div>
      </div>
      <div className="cts-split">
        <section className="cts-card">
          <h2>About</h2>
          {facts.some(([, v]) => v) && (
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
          )}
          <BrandLinks data={d} />
          {d.description ? <p className="cts-pre">{d.description}</p> : <p className="cts-muted">No description yet.</p>}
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
            searchText={(l) => [l.data.title, l.data.inspiration, ...l.data.pieces.map((x) => x.piece)]}
            empty={<p className="cts-muted">None of its products are in a look yet.</p>}
            render={(l) => (
              <li key={l.id}>
                <Link to={{ page: "look", id: l.id }} go={ws.go}>
                  {l.data.title}
                </Link>{" "}
                <span className="cts-muted">
                  ·{" "}
                  {l.data.pieces
                    .filter((x) => products.some((p) => p.id === x.productId))
                    .map((x) => x.piece)
                    .join(", ")}
                </span>
              </li>
            )}
          />
        </section>
      </div>
      <div className="cts-toolbar cts-gap">
        <h2>Products</h2>
        {allProducts.length > 0 && <SearchInput value={query} onChange={setQuery} label="Search this brand's products" placeholder="Name, variant, category, colour" />}
      </div>
      {productRows.length ? (
        <section className="cts-card cts-table-card">
          <div className="cts-table-wrap">
            <table className="cts-table cts-brand-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="cts-hide-sm">Marketplace</th>
                  <th scope="col" className="num">Price</th>
                  <th scope="col" className="num cts-hide-sm">Looks</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {productPage.items.map((p) => (
                  <tr key={p.id} onClick={() => ws.go({ page: "product", id: p.id })}>
                    <th scope="row">
                      <span className="cts-row-inline">
                        <Thumb imageId={p.data.imageId} label={p.data.name} size="sm" />
                        <span>
                          <Link to={{ page: "product", id: p.id }} go={ws.go} onClick={(e) => e.stopPropagation()}>
                            {p.data.name}
                          </Link>
                          {p.data.variant && <span className="cts-row-sub">{p.data.variant}</span>}
                        </span>
                      </span>
                    </th>
                    <td>{p.data.category}</td>
                    <td className="cts-hide-sm">{marketplaces[p.data.marketplace]}</td>
                    <td className="num">{rupiah(p.data.price)}</td>
                    <td className="num cts-hide-sm">{ws.state.looks.filter((l) => l.data.pieces.some((x) => x.productId === p.id)).length}</td>
                    <td>{p.data.confirmed ? <Tag tone="ok">Checked</Tag> : <Tag tone="warn">To check</Tag>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination paged={productPage} label="Brand product pages" />
        </section>
      ) : query ? (
        <p className="cts-muted">No products of this brand match “{query}”.</p>
      ) : (
        <section className="cts-card">
          <Empty
            title="No products yet"
            action={
              <button className="cts-btn secondary" onClick={() => ws.setProductModal({ brandId: id })}>
                <Plus size={15} /> Add a {d.name} product
              </button>
            }
          >
            Add a product here, or choose this brand when you edit an existing product.
          </Empty>
        </section>
      )}
    </>
  );
}
