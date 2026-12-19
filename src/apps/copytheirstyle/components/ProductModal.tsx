import { Check, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { categories, marketplaces, productSchema, SHORT_DESCRIPTION_MAX, type Product, type RecordItem } from "../../../../shared/copytheirstyle/model";
import type { Workspace } from "../useWorkspace";
import { Field, ImagePicker } from "./ui";
import { blankBrand } from "./BrandModal";

const NEW_BRAND = "__new";

export const blankProduct: Product = {
  name: "",
  brandId: "",
  variant: "",
  category: "Tops",
  marketplace: "shopee",
  affiliateUrl: "",
  listingUrl: "",
  colors: "",
  sizes: "",
  material: "",
  sellerClaims: "",
  notes: "",
  price: null,
  commission: null,
  confirmed: false,
  imageId: null,
  shortDescription: "",
  card: null,
  images: [],
  description: "",
  styleTags: null,
};
const num = (v: string) => (v === "" ? null : Number(v));

export function ProductModal({ ws, record, brandId, close }: { ws: Workspace; record?: RecordItem<Product>; brandId?: string; close: () => void }) {
  const [data, setData] = useState<Product>(record ? { ...blankProduct, ...record.data } : { ...blankProduct, brandId: brandId ?? "" });
  // Typing a new brand name creates the brand row when the product is saved.
  const [newBrand, setNewBrand] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof Product>(key: K, value: Product[K]) => setData((d) => ({ ...d, [key]: value }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = productSchema.safeParse(data);
    if (!parsed.success) return setError(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" · "));
    try {
      if (newBrand !== null) {
        const name = newBrand.trim();
        if (!name) return setError("Type the new brand's name, or pick an existing brand.");
        const existing = ws.state.brands.find((b) => b.data.name.toLowerCase() === name.toLowerCase());
        parsed.data.brandId = existing ? existing.id : (await ws.saveBrand({ ...blankBrand, name })).id;
        set("brandId", parsed.data.brandId);
        setNewBrand(null);
      }
      const saved = await ws.save("product", parsed.data, record);
      close();
      if (!record) ws.go({ page: "product", id: saved.id });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function remove() {
    if (record && (await ws.remove("product", record.id).catch(() => false))) {
      close();
      ws.go({ page: "products" });
    }
  }
  return (
    <div className="cts-overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <section role="dialog" aria-modal="true" aria-label="Product editor" className="cts-modal">
        <header className="cts-modal-head">
          <div>
            <p className="cts-eyebrow">Product</p>
            <h2>{record ? "Edit product" : "Add a product"}</h2>
          </div>
          <button className="cts-icon-btn" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </header>
        <form onSubmit={submit}>
          <div className="cts-modal-body">
            {error && (
              <div role="alert" className="cts-banner error">
                {error}
              </div>
            )}
            {record ? (
              <p className="cts-muted cts-small">Add, remove and choose photos in the Photos section of the product page.</p>
            ) : (
              <ImagePicker
                label="First photo"
                imageId={data.imageId}
                onChange={(id) => setData((d) => ({ ...d, imageId: id, images: id ? [{ imageId: id, source: "upload" }] : [] }))}
                onBusy={setUploading}
                hint="Becomes the thumbnail. Add more photos on the product page. JPEG, PNG or WebP, up to 5 MB."
              />
            )}
            <div className="cts-grid2">
              <Field label="Marketplace">
                <select value={data.marketplace} onChange={(e) => set("marketplace", e.target.value as Product["marketplace"])}>
                  {Object.entries(marketplaces).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Category">
                <select value={data.category} onChange={(e) => set("category", e.target.value as Product["category"])}>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Affiliate link" hint="Saved exactly as entered. Posts may only use this link for this product.">
              <input required type="url" value={data.affiliateUrl} onChange={(e) => set("affiliateUrl", e.target.value)} placeholder="https://vt.tokopedia.com/… or https://s.shopee.co.id/…" />
            </Field>
            <Field label="Original listing URL · optional">
              <input type="url" value={data.listingUrl} onChange={(e) => set("listingUrl", e.target.value)} placeholder="https://shopee.co.id/…" />
            </Field>
            <div className="cts-grid2">
              <Field label="Product name">
                <input required value={data.name} onChange={(e) => set("name", e.target.value)} placeholder="As listed, e.g. Kemeja Linen Oversized" />
              </Field>
              <Field label="Brand" hint={newBrand !== null ? "Created when you save the product." : undefined}>
                {newBrand === null ? (
                  <select
                    value={data.brandId}
                    onChange={(e) => (e.target.value === NEW_BRAND ? setNewBrand("") : set("brandId", e.target.value))}
                  >
                    <option value="">No brand</option>
                    {ws.state.brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.data.name}
                      </option>
                    ))}
                    <option value={NEW_BRAND}>+ New brand…</option>
                  </select>
                ) : (
                  <span className="cts-inline-input">
                    <input autoFocus aria-label="New brand name" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} placeholder="New brand name" />
                    <button type="button" className="cts-btn text" onClick={() => setNewBrand(null)}>
                      Pick existing
                    </button>
                  </span>
                )}
              </Field>
              <Field label="Variant you promote">
                <input value={data.variant} onChange={(e) => set("variant", e.target.value)} placeholder="e.g. Cream, size M" />
              </Field>
              <Field label="Price (IDR) · optional">
                <input type="number" min="0" value={data.price ?? ""} onChange={(e) => set("price", num(e.target.value))} />
              </Field>
              <Field label="Colours available">
                <input value={data.colors} onChange={(e) => set("colors", e.target.value)} placeholder="Cream, black, sage" />
              </Field>
              <Field label="Sizes / size chart">
                <input value={data.sizes} onChange={(e) => set("sizes", e.target.value)} placeholder="S–XL, LD 100–116 cm" />
              </Field>
            </div>
            <Field label={`Short description · optional · ${data.shortDescription.length}/${SHORT_DESCRIPTION_MAX}`} hint="Shown on the product card under the name. Keep it factual.">
              <textarea rows={2} maxLength={SHORT_DESCRIPTION_MAX} value={data.shortDescription} onChange={(e) => set("shortDescription", e.target.value)} placeholder="e.g. Kemeja linen oversized, adem untuk sehari-hari" />
            </Field>
            <Field label="Description · optional" hint="The full description from the listing or brand: fit, fabric, details. Your LLM reads it over MCP; it is not printed on the card.">
              <textarea rows={4} maxLength={6000} value={data.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
            <Field label="Material" hint="Only what the listing states. Leave empty if unknown.">
              <input value={data.material} onChange={(e) => set("material", e.target.value)} placeholder="e.g. Linen rami" />
            </Field>
            <Field label="Seller claims · unverified" hint="Never repeated in posts.">
              <textarea rows={2} value={data.sellerClaims} onChange={(e) => set("sellerClaims", e.target.value)} placeholder="e.g. anti kusut, adem" />
            </Field>
            <div className="cts-grid2">
              <Field label="Commission (%) · optional">
                <input type="number" min="0" max="100" step="0.01" value={data.commission ?? ""} onChange={(e) => set("commission", num(e.target.value))} />
              </Field>
            </div>
            <Field label="Your notes">
              <textarea rows={3} value={data.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Fit notes from the reviews, what it pairs with…" />
            </Field>
            <label className="cts-check">
              <input type="checkbox" checked={data.confirmed} onChange={(e) => set("confirmed", e.target.checked)} />
              <span>I checked the listing: the name, variant and link are right.</span>
            </label>
          </div>
          <footer className="cts-modal-foot">
            {record && (
              <button type="button" className="cts-btn text danger" onClick={remove}>
                <Trash2 size={15} /> Delete
              </button>
            )}
            <span className="cts-spacer" />
            <button type="button" className="cts-btn secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="cts-btn primary" disabled={ws.busy || uploading}>
              <Check size={16} /> Save product
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
