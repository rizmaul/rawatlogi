// Generate look images with Gemini from the look's linked products, and show the results.
import { Download, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import type { GeneratedImage, Look, RecordItem } from "../../../../shared/copytheirstyle/model";
import { dateTime, imageUrl } from "../lib";
import type { Workspace } from "../useWorkspace";
import { Thumb } from "./ui";

/** What the generator shows of a linked product. */
export type PieceProduct = { id: string; name: string; variant: string; imageId: string | null; price: number | null };

export function LookImages({
  ws,
  record,
  data,
  dirty,
  product,
  onGenerated,
  onRemove,
}: {
  ws: Workspace;
  record: RecordItem<Look>;
  data: Look;
  dirty: boolean;
  /** A linked product by ID (from the look's detail response). */
  product: (id: string) => PieceProduct | undefined;
  onGenerated: (look: RecordItem<Look>) => void;
  onRemove: (imageId: string) => void;
}) {
  const products = [...new Set(data.pieces.map((p) => p.productId).filter(Boolean))]
    .map(product)
    .filter((p): p is PieceProduct => !!p);
  const withPhoto = products.filter((p) => p.imageId).map((p) => p.id);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const selected = (chosen ?? withPhoto).filter((id) => withPhoto.includes(id));
  const [generating, setGenerating] = useState(false);
  const images: GeneratedImage[] = data.generatedImages ?? [];
  const toggle = (id: string) => setChosen(selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id]);

  async function generate() {
    setGenerating(true);
    try {
      const result = await ws.mutate<{ look: RecordItem<Look>; generated: number }>(`/looks/${record.id}/images`, { productIds: selected });
      onGenerated(result.look);
      ws.setNotice(`${result.generated} image${result.generated === 1 ? "" : "s"} generated`);
    } catch {
      // The workspace banner shows the error.
    } finally {
      setGenerating(false);
    }
  }
  const reason = dirty
    ? "Save your changes first."
    : products.length === 0
      ? "Link products to the pieces first."
      : withPhoto.length === 0
        ? "None of the linked products has a photo yet."
        : selected.length === 0
          ? "Choose at least one product."
          : "";

  return (
    <section className="cts-card cts-gap">
      <div className="cts-row-inline between">
        <h2>Generated images</h2>
        <span className="cts-muted">Gemini · 3 images · 9:16</span>
      </div>
      <p className="cts-muted">Choose the products to wear. Their photos are sent to Gemini, which returns three 9:16 photos of the outfit. Generation can take a minute or two.</p>
      {products.length > 0 && (
        <ul className="cts-plain cts-gen-products">
          {products.map((p) => (
            <li key={p.id}>
              <label className="cts-check">
                <input type="checkbox" checked={selected.includes(p.id)} disabled={!p.imageId || generating} onChange={() => toggle(p.id)} />
                <Thumb imageId={p.imageId} label={p.name} size="sm" />
                <span>
                  {p.name}
                  {p.variant ? ` (${p.variant})` : ""}
                  {!p.imageId && <span className="cts-muted"> · no photo</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="cts-row-inline">
        <button type="button" className="cts-btn primary" disabled={!!reason || generating || ws.busy} onClick={generate}>
          <Sparkles size={15} /> {generating ? "Generating…" : "Generate images"}
        </button>
        {reason && !generating && <span className="cts-muted">{reason}</span>}
      </div>
      {images.length > 0 && (
        <ul className="cts-gen-grid">
          {images.map((g) => (
            <li key={g.imageId}>
              <a href={imageUrl(g.imageId)} target="_blank" rel="noreferrer">
                <img src={imageUrl(g.imageId)} alt="Generated look" loading="lazy" />
              </a>
              <div className="cts-row-inline between">
                <span className="cts-muted">{dateTime(g.createdAt)}</span>
                <span className="cts-row-inline">
                  <a className="cts-icon-btn" href={imageUrl(g.imageId)} download={`look-${g.imageId.slice(0, 8)}`} aria-label="Download image">
                    <Download size={14} />
                  </a>
                  <button type="button" className="cts-icon-btn" aria-label="Remove image" onClick={() => onRemove(g.imageId)}>
                    <Trash2 size={14} />
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {images.length !== (record.data.generatedImages ?? []).length && (
        <p className="cts-muted">Removed images are deleted when you save the look.</p>
      )}
    </section>
  );
}
