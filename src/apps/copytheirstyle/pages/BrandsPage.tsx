import { ExternalLink, Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { brandOrigins, marketplaces, priceTiers, type Brand } from "../../../../shared/copytheirstyle/model";
import type { BrandDetail, BrandTable, ProductTable } from "../../../../shared/copytheirstyle/views";
import { qs, rupiah } from "../lib";
import { useDebounced, useView } from "../useView";
import type { Workspace } from "../useWorkspace";
import { Empty, Link, Tag, Thumb } from "../components/ui";
import { PagedList, Pagination, SearchInput, useServerPaged } from "../components/Pager";
import { DeleteButton, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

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

const PAGE_SIZE = 15;

export function BrandsPage({ ws }: { ws: Workspace }) {
  const [query, setQuery] = useState("");
  const [origin, setOrigin] = useState("");
  const q = useDebounced(query);
  const [total, setTotal] = useState(0);
  const paged = useServerPaged(total, PAGE_SIZE, `${q}|${origin}`);
  const view = useView<BrandTable>(ws, "/tables/brands" + qs({ q, origin, page: paged.current, pageSize: PAGE_SIZE }));
  const table = view.data;
  useEffect(() => setTotal(table?.total ?? 0), [table?.total]);
  const rows = table?.items ?? [];
  const selection = useSelection();
  const unbranded = table?.unbranded ?? 0;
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
        {!!table?.all && <SelectToggle selection={selection} />}
      </div>
      <SelectionBar ws={ws} selection={selection} kind="brand" shownIds={rows.map((r) => r.id)} />
      {!table ? (
        <p className="cts-muted">{view.error ?? "Loading brands…"}</p>
      ) : rows.length ? (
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
                {rows.map(({ products, looks, minPrice, maxPrice, ...b }) => (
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
                    <td className="num">{products}</td>
                    <td className="num cts-hide-sm">{looks}</td>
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
            title={table.all ? "No matching brands" : "No brands yet"}
            action={
              !table.all && (
                <button className="cts-btn secondary" onClick={() => ws.setBrandModal({})}>
                  <Plus size={15} /> Add your first brand
                </button>
              )
            }
          >
            {table.all ? "Try another search or origin." : "Add the brands you promote, then link each product to its brand."}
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

const BRAND_PAGE_SIZE = 10;

export function BrandPage({ ws, id }: { ws: Workspace; id: string }) {
  const view = useView<BrandDetail>(ws, "/details/brands/" + encodeURIComponent(id));
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [total, setTotal] = useState(0);
  const productPage = useServerPaged(total, BRAND_PAGE_SIZE, `${id}|${q}`);
  const productView = useView<ProductTable>(ws, "/tables/products" + qs({ brand: id, q, page: productPage.current, pageSize: BRAND_PAGE_SIZE }));
  useEffect(() => setTotal(productView.data?.total ?? 0), [productView.data?.total]);
  const productRows = productView.data?.items ?? [];
  if (view.loading) return <p className="cts-muted">Loading brand…</p>;
  if (view.error && !view.notFound) return <p className="cts-muted">{view.error}</p>;
  const b = view.data?.brand;
  if (!b)
    return (
      <section className="cts-card">
        <Empty title="Brand not found" action={<Link className="cts-btn secondary" to={{ page: "brands" }} go={ws.go}>Back to brands</Link>}>
          It may have been deleted.
        </Empty>
      </section>
    );
  const d = b.data;
  const { products, looks, minPrice, maxPrice } = view.data!;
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
              {products} product{products === 1 ? "" : "s"} · {looks.length} look{looks.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        <div className="cts-actions">
          <button className="cts-btn secondary" onClick={() => ws.setBrandModal({ record: b, products })}>
            <Pencil size={15} /> Edit
          </button>
          <DeleteButton
            ws={ws}
            kind="brand"
            id={id}
            name={d.name}
            done={() => ws.go({ page: "brands" })}
            disabled={products > 0}
            title={products ? "Move or delete this brand's products first" : undefined}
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
            searchText={(l) => [l.title, l.inspiration, ...l.pieces]}
            empty={<p className="cts-muted">None of its products are in a look yet.</p>}
            render={(l) => (
              <li key={l.id}>
                <Link to={{ page: "look", id: l.id }} go={ws.go}>
                  {l.title}
                </Link>{" "}
                <span className="cts-muted">· {l.pieces.join(", ")}</span>
              </li>
            )}
          />
        </section>
      </div>
      <div className="cts-toolbar cts-gap">
        <h2>Products</h2>
        {products > 0 && <SearchInput value={query} onChange={setQuery} label="Search this brand's products" placeholder="Name, variant, category, colour" />}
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
                {productRows.map((p) => (
                  <tr key={p.id} onClick={() => ws.go({ page: "product", id: p.id })}>
                    <th scope="row">
                      <span className="cts-row-inline">
                        <Thumb imageId={p.imageId} label={p.name} size="sm" />
                        <span>
                          <Link to={{ page: "product", id: p.id }} go={ws.go} onClick={(e) => e.stopPropagation()}>
                            {p.name}
                          </Link>
                          {p.variant && <span className="cts-row-sub">{p.variant}</span>}
                        </span>
                      </span>
                    </th>
                    <td>{p.category}</td>
                    <td className="cts-hide-sm">{marketplaces[p.marketplace]}</td>
                    <td className="num">{rupiah(p.price)}</td>
                    <td className="num cts-hide-sm">{p.looks}</td>
                    <td>{p.confirmed ? <Tag tone="ok">Checked</Tag> : <Tag tone="warn">To check</Tag>}</td>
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
