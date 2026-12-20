import { Check, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { brandOrigins, brandSchema, priceTiers, type Brand, type RecordItem } from "../../../../shared/copytheirstyle/model";
import type { Workspace } from "../useWorkspace";
import { Field, ImagePicker } from "./ui";

export const blankBrand: Brand = {
  name: "",
  logoImageId: null,
  origin: null,
  priceTier: null,
  website: "",
  officialStore: "",
  instagram: "",
  tiktok: "",
  description: "",
  notes: "",
};

/** `products`: how many products link the brand (from the brand page), to explain why Delete is off. */
export function BrandModal({ ws, record, products, close }: { ws: Workspace; record?: RecordItem<Brand>; products: number; close: () => void }) {
  const [data, setData] = useState<Brand>(record?.data ?? blankBrand);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof Brand>(key: K, value: Brand[K]) => setData((d) => ({ ...d, [key]: value }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = brandSchema.safeParse(data);
    if (!parsed.success) return setError(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" · "));
    try {
      const saved = await ws.saveBrand(parsed.data, record);
      close();
      if (!record) ws.go({ page: "brand", id: saved.id });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function remove() {
    if (record && (await ws.removeBrand(record.id).catch(() => false))) {
      close();
      ws.go({ page: "brands" });
    }
  }
  return (
    <div className="cts-overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <section role="dialog" aria-modal="true" aria-label="Brand editor" className="cts-modal">
        <header className="cts-modal-head">
          <div>
            <p className="cts-eyebrow">Brand</p>
            <h2>{record ? "Edit brand" : "Add a brand"}</h2>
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
            <Field label="Brand name" hint="Each brand name can exist only once (case doesn't matter).">
              <input required value={data.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Erigo, Uniqlo, This Is April" />
            </Field>
            <ImagePicker label="Logo" imageId={data.logoImageId} onChange={(id) => set("logoImageId", id)} onBusy={setUploading} hint="Shown in the brand list. JPEG, PNG or WebP, up to 5 MB." />
            <div className="cts-grid2">
              <Field label="Origin">
                <select value={data.origin ?? ""} onChange={(e) => set("origin", (e.target.value || null) as Brand["origin"])}>
                  <option value="">Not recorded</option>
                  {Object.entries(brandOrigins).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Price tier">
                <select value={data.priceTier ?? ""} onChange={(e) => set("priceTier", (e.target.value || null) as Brand["priceTier"])}>
                  <option value="">Not recorded</option>
                  {Object.entries(priceTiers).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Instagram handle">
                <input value={data.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="erigo.store" />
              </Field>
              <Field label="TikTok handle">
                <input value={data.tiktok} onChange={(e) => set("tiktok", e.target.value)} placeholder="erigostore" />
              </Field>
            </div>
            <Field label="Website · optional">
              <input type="url" value={data.website} onChange={(e) => set("website", e.target.value)} placeholder="https://…" />
            </Field>
            <Field label="Official marketplace store · optional" hint="The brand's own store on TikTok Shop, Shopee, Tokopedia or Lazada.">
              <input type="url" value={data.officialStore} onChange={(e) => set("officialStore", e.target.value)} placeholder="https://shopee.co.id/…" />
            </Field>
            <Field label="About the brand" hint="Facts only: style, signature pieces, who it's for.">
              <textarea rows={3} value={data.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
            <Field label="Your notes" hint="Sizing tendencies, quality, which items convert well…">
              <textarea rows={3} value={data.notes} onChange={(e) => set("notes", e.target.value)} />
            </Field>
          </div>
          <footer className="cts-modal-foot">
            {record && (
              <button
                type="button"
                className="cts-btn text danger"
                onClick={remove}
                disabled={products > 0}
                title={products ? `Move its ${products} product${products === 1 ? "" : "s"} to another brand first` : undefined}
              >
                <Trash2 size={15} /> Delete
              </button>
            )}
            <span className="cts-spacer" />
            <button type="button" className="cts-btn secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="cts-btn primary" disabled={ws.busy || uploading}>
              <Check size={16} /> Save brand
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
