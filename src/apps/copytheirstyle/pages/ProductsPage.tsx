import { ExternalLink, Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { categories, marketplaces } from "../../../../shared/copytheirstyle/model";
import type { ProductDetail, ProductRow as ProductRowData, ProductTable } from "../../../../shared/copytheirstyle/views";
import { aesthetics } from "../../../../shared/copytheirstyle/brand";
import {
  colorFamilies,
  formalityLabels,
  occasions,
  patterns,
  seasons,
  silhouettes,
  styleRoles,
  type StyleFilter,
  type StyleTags,
} from "../../../../shared/copytheirstyle/styleTags";
import { qs, rupiah } from "../lib";
import { useDebounced, useView } from "../useView";
import type { Workspace } from "../useWorkspace";
import { AskLLM, Empty, Link, Tag, Thumb } from "../components/ui";
import { ProductCardPanel } from "../components/ProductCards";
import { ProductPhotos } from "../components/ProductPhotos";
import { PagedList, Pagination, SearchInput, useServerPaged } from "../components/Pager";
import { DeleteButton, Selectable, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

export function ProductRow({ ws, row: p }: { ws: Workspace; row: ProductRowData }) {
  return (
    <Link to={{ page: "product", id: p.id }} go={ws.go} className="cts-row">
      <Thumb imageId={p.imageId} label={p.name} />
      <span className="cts-grow">
        <span className="cts-row-title">{p.name}</span>
        <span className="cts-row-sub">{[p.brandName, p.variant, p.category].filter(Boolean).join(" · ")}</span>
        {p.styleTags && (
          <span className="cts-tags">
            <Tag>{colorFamilies[p.styleTags.colorFamily]}</Tag>
            <Tag>{formalityLabels[p.styleTags.formality as keyof typeof formalityLabels]}</Tag>
            {p.styleTags.aesthetics.map((a) => (
              <Tag key={a} tone="clay">{aesthetics[a].label}</Tag>
            ))}
            {p.styleTags.flags.length > 0 && <Tag tone="warn">Check tags</Tag>}
          </span>
        )}
      </span>
      <Tag tone="sage">{marketplaces[p.marketplace]}</Tag>
      <span className="cts-row-meta cts-hide-sm">{rupiah(p.price)}</span>
      <span className="cts-row-meta cts-hide-sm">{p.looks} looks</span>
      {!p.confirmed && <Tag tone="warn">To check</Tag>}
    </Link>
  );
}

const PAGE_SIZE = 15;

export function ProductsPage({ ws }: { ws: Workspace }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  // "" = all brands, "none" = products without a brand, otherwise a brand ID.
  const [brand, setBrand] = useState("");
  const [style, setStyle] = useState<StyleFilter>({});
  const [tagged, setTagged] = useState(""); // "" all, "yes", "no", "flagged"
  const setStyleKey = (key: keyof StyleFilter, value: string) =>
    setStyle((f) => ({ ...f, [key]: key.startsWith("formality") ? (value ? Number(value) : undefined) : value || undefined }));
  const q = useDebounced(query);
  const filters = { q, category, brand, tagged, ...style, flagged: undefined };
  const resetKey = JSON.stringify(filters);
  const [total, setTotal] = useState(0);
  const paged = useServerPaged(total, PAGE_SIZE, resetKey);
  const view = useView<ProductTable>(ws, "/tables/products" + qs({ ...filters, page: paged.current, pageSize: PAGE_SIZE }));
  const table = view.data;
  useEffect(() => setTotal(table?.total ?? 0), [table?.total]);
  const items = table?.items ?? [];
  const styleSelect = (key: keyof StyleFilter, label: string, options: Record<string, string>) => (
    <select className="cts-select" aria-label={label} value={String(style[key] ?? "")} onChange={(e) => setStyleKey(key, e.target.value)}>
      <option value="">{label}: any</option>
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
  const formalityOptions = Object.fromEntries(Object.entries(formalityLabels).map(([k, v]) => [k, `${k} ${v}`]));
  const selection = useSelection();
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
          {ws.brands.map((b) => (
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
        <span className="cts-spacer" />
        {!!table?.all && <SelectToggle selection={selection} />}
      </div>
      {table?.hasTags && (
        <div className="cts-toolbar" role="group" aria-label="Filter by style tags">
          {styleSelect("role", "Role", styleRoles)}
          {styleSelect("aesthetic", "Aesthetic", Object.fromEntries(Object.entries(aesthetics).map(([k, v]) => [k, v.label])))}
          {styleSelect("occasion", "Occasion", occasions)}
          {styleSelect("colorFamily", "Colour", colorFamilies)}
          {styleSelect("season", "Season", { warm: seasons.warm, cool: seasons.cool })}
          {styleSelect("formalityMin", "Formality from", formalityOptions)}
          {styleSelect("formalityMax", "Formality to", formalityOptions)}
          <select className="cts-select" aria-label="Tagging" value={tagged} onChange={(e) => setTagged(e.target.value)}>
            <option value="">Tagged or not</option>
            <option value="yes">Tagged</option>
            <option value="no">Not tagged</option>
            <option value="flagged">Tags to check</option>
          </select>
          {(Object.values(style).some((v) => v !== undefined) || tagged) && (
            <button className="cts-btn secondary" onClick={() => (setStyle({}), setTagged(""))}>
              Clear style filters
            </button>
          )}
          <span className="cts-muted">Style tags are AI guesses from the photo, not brand facts.</span>
        </div>
      )}
      <SelectionBar ws={ws} selection={selection} kind="product" shownIds={items.map((p) => p.id)} />
      {view.error && !table ? (
        <p className="cts-muted">{view.error}</p>
      ) : !table ? (
        <p className="cts-muted">Loading products…</p>
      ) : items.length ? (
        <>
          <div className="cts-list" aria-busy={view.loading}>
            {items.map((p) => (
              <Selectable key={p.id} selection={selection} id={p.id} label={p.name}>
                <ProductRow ws={ws} row={p} />
              </Selectable>
            ))}
          </div>
          <Pagination paged={paged} label="Product pages" />
        </>
      ) : (
        <section className="cts-card">
          <Empty
            title={table.all ? "No matching products" : "No products yet"}
            action={
              !table.all && (
                <button className="cts-btn secondary" onClick={() => ws.setProductModal({})}>
                  <Plus size={15} /> Add your first product
                </button>
              )
            }
          >
            {table.all ? "Try another search or category." : "Add clothes, pants, shoes and accessories from TikTok Shop, Shopee or any marketplace."}
          </Empty>
        </section>
      )}
    </>
  );
}

export function ProductPage({ ws, id }: { ws: Workspace; id: string }) {
  const view = useView<ProductDetail>(ws, "/details/products/" + encodeURIComponent(id));
  useEffect(() => {
    if (view.data && !view.loading) ws.drawCards([view.data.product]);
  }, [view.data, view.loading]);
  if (view.loading) return <p className="cts-muted">Loading product…</p>;
  if (view.error && !view.notFound) return <p className="cts-muted">{view.error}</p>;
  const p = view.data?.product;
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
  const looks = view.data!.looks;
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
          <DeleteButton ws={ws} kind="product" id={id} name={d.name} done={() => ws.go({ page: "products" })} />
          <AskLLM
            label="Ask LLM to write about it"
            text={`Use the copytheirstyle MCP: call get_writing_brief for product ${id} ("${d.name}"), write drafts for all five platforms following its guidelines and budgets, then call save_drafts with productId ${id}.`}
            notify={ws.setNotice}
            fail={ws.setError}
          />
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
            searchText={(l) => [l.title, l.inspiration, l.piece]}
            empty={<p className="cts-muted">Not linked to a look yet.</p>}
            render={(l) => (
              <li key={l.id}>
                <Link to={{ page: "look", id: l.id }} go={ws.go}>
                  {l.title}
                </Link>{" "}
                <span className="cts-muted">· {l.piece}</span>
              </li>
            )}
          />
        </section>
      </div>
      <StyleTagsPanel tags={d.styleTags} />
      <ProductPhotos key={p.id} ws={ws} record={p} />
      <ProductCardPanel ws={ws} record={p} />
    </>
  );
}

function StyleTagsPanel({ tags }: { tags: StyleTags | null }) {
  if (!tags) return null;
  const rows: [string, string][] = [
    ["Role", styleRoles[tags.role]],
    ["Colour", `${colorFamilies[tags.colorFamily]} · ${tags.primaryColor}`],
    ["Pattern", patterns[tags.pattern]],
    ["Formality", `${tags.formality}/5 · ${formalityLabels[tags.formality as keyof typeof formalityLabels]}`],
    ["Aesthetic", tags.aesthetics.map((a) => aesthetics[a].label).join(", ")],
    ["Silhouette", silhouettes[tags.silhouette]],
    ["Season", seasons[tags.season]],
    ["Occasions", tags.occasions.map((o) => occasions[o]).join(", ")],
    ["Confidence", tags.confidence],
  ];
  return (
    <section className="cts-card">
      <h2>Style tags</h2>
      <p className="cts-muted">
        {tags.source === "user"
          ? "Set by hand."
          : `AI guess from the photo and store text${tags.model ? ` (${tags.model})` : ""}${tags.taggedAt ? `, ${new Date(tags.taggedAt).toLocaleDateString("id-ID")}` : ""}. Use for finding and combining pieces, not as brand facts.`}
      </p>
      <dl className="cts-facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3>Feel</h3>
      <p className="cts-pre">{tags.feel}</p>
      {tags.flags.length > 0 && (
        <>
          <h3>To check</h3>
          <ul>
            {tags.flags.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
