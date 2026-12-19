import { ExternalLink, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { categories, marketplaces, type Product, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { aesthetics } from "../../../../shared/copytheirstyle/brand";
import {
  colorFamilies,
  formalityLabels,
  matchesStyle,
  occasions,
  patterns,
  seasons,
  silhouettes,
  styleRoles,
  type StyleFilter,
  type StyleTags,
} from "../../../../shared/copytheirstyle/styleTags";
import { rupiah } from "../lib";
import type { Workspace } from "../useWorkspace";
import { AskLLM, Empty, Link, Tag, Thumb } from "../components/ui";
import { ProductCardPanel } from "../components/ProductCards";
import { ProductPhotos } from "../components/ProductPhotos";
import { matchesQuery, PagedList, Pagination, SearchInput, usePaged } from "../components/Pager";
import { DeleteButton, Selectable, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

export function ProductRow({ ws, record: p }: { ws: Workspace; record: RecordItem<Product> }) {
  const looks = ws.state.looks.filter((l) => l.data.pieces.some((x) => x.productId === p.id)).length;
  return (
    <Link to={{ page: "product", id: p.id }} go={ws.go} className="cts-row">
      <Thumb imageId={p.data.imageId} label={p.data.name} />
      <span className="cts-grow">
        <span className="cts-row-title">{p.data.name}</span>
        <span className="cts-row-sub">{[ws.brandName(p), p.data.variant, p.data.category].filter(Boolean).join(" · ")}</span>
        {p.data.styleTags && (
          <span className="cts-tags">
            <Tag>{colorFamilies[p.data.styleTags.colorFamily]}</Tag>
            <Tag>{formalityLabels[p.data.styleTags.formality as keyof typeof formalityLabels]}</Tag>
            {p.data.styleTags.aesthetics.map((a) => (
              <Tag key={a} tone="clay">{aesthetics[a].label}</Tag>
            ))}
            {p.data.styleTags.flags.length > 0 && <Tag tone="warn">Check tags</Tag>}
          </span>
        )}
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
  const [style, setStyle] = useState<StyleFilter>({});
  const [tagged, setTagged] = useState(""); // "" all, "yes", "no", "flagged"
  const setStyleKey = (key: keyof StyleFilter, value: string) =>
    setStyle((f) => ({ ...f, [key]: key.startsWith("formality") ? (value ? Number(value) : undefined) : value || undefined }));
  const hasTags = ws.state.products.some((p) => p.data.styleTags);
  const list = useMemo(
    () =>
      ws.state.products.filter(
        (p) =>
          (!category || p.data.category === category) &&
          (!brand || (brand === "none" ? !p.data.brandId : p.data.brandId === brand)) &&
          matchesStyle(p.data.styleTags, style) &&
          (!tagged ||
            (tagged === "yes" ? !!p.data.styleTags : tagged === "no" ? !p.data.styleTags : !!p.data.styleTags?.flags.length)) &&
          matchesQuery(query, [p.data.name, ws.brandName(p), p.data.variant, p.data.colors, p.data.category, marketplaces[p.data.marketplace]]),
      ),
    [ws.state, query, category, brand, style, tagged],
  );
  const paged = usePaged(list, 15, `${query}|${category}|${brand}|${JSON.stringify(style)}|${tagged}`);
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
  const selection = useSelection(ws.state.products.map((p) => p.id));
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
        <span className="cts-spacer" />
        {ws.state.products.length > 0 && <SelectToggle selection={selection} />}
      </div>
      {hasTags && (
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
      <SelectionBar ws={ws} selection={selection} kind="product" shownIds={list.map((p) => p.id)} />
      {list.length ? (
        <>
          <div className="cts-list">
            {paged.items.map((p) => (
              <Selectable key={p.id} selection={selection} id={p.id} label={p.data.name}>
                <ProductRow ws={ws} record={p} />
              </Selectable>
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
