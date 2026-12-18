// "Create a post" from a look: choose up to 5 of the look's generated images; the new post gets them
// followed by each linked product's card (or its thumbnail when it has no card yet).
import { Check, X } from "lucide-react";
import { useState } from "react";
import { MAX_LOOK_IMAGES_IN_POST, type Look, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { imageUrl } from "../lib";
import type { Workspace } from "../useWorkspace";
import { Thumb } from "./ui";

export function CreatePostModal({ ws, look, close }: { ws: Workspace; look: RecordItem<Look>; close: () => void }) {
  const images = look.data.generatedImages ?? [];
  const [chosen, setChosen] = useState<string[]>([]);
  const products = [...new Set(look.data.pieces.map((p) => p.productId).filter(Boolean))]
    .map((id) => ws.product(id))
    .filter((p) => !!p);
  const full = chosen.length >= MAX_LOOK_IMAGES_IN_POST;
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : full ? c : [...c, id]));
  return (
    <div className="cts-overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <section role="dialog" aria-modal="true" aria-label="Create a post" className="cts-modal">
        <header className="cts-modal-head">
          <div>
            <p className="cts-eyebrow">{look.data.title}</p>
            <h2>Create a post</h2>
          </div>
          <button className="cts-icon-btn" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </header>
        <div className="cts-modal-body">
          <div className="cts-row-inline between">
            <h3>Look images</h3>
            <span className={"cts-muted" + (full ? " cts-strong" : "")}>
              {chosen.length}/{MAX_LOOK_IMAGES_IN_POST} chosen
            </span>
          </div>
          {images.length === 0 ? (
            <p className="cts-muted">This look has no generated images yet. Generate some on the look page, or create the post with product cards only.</p>
          ) : (
            <ul className="cts-pick-grid" aria-label="Look images">
              {images.map((g, i) => {
                const on = chosen.includes(g.imageId);
                return (
                  <li key={g.imageId}>
                    <button
                      type="button"
                      className={"cts-photo" + (on ? " on" : "")}
                      aria-pressed={on}
                      aria-label={`Look image ${i + 1}`}
                      disabled={!on && full}
                      onClick={() => toggle(g.imageId)}
                    >
                      <img src={imageUrl(g.imageId)} alt="" loading="lazy" />
                      {on && <span className="cts-pick-order">{chosen.indexOf(g.imageId) + 1}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <h3 className="cts-gap">Product images added after them</h3>
          {products.length === 0 ? (
            <p className="cts-muted">No products are linked to this look's pieces.</p>
          ) : (
            <ul className="cts-plain">
              {products.map((p) => (
                <li key={p.id} className="cts-row-inline">
                  <Thumb imageId={p.data.card?.imageId ?? p.data.imageId} label={p.data.name} size="sm" />
                  <span>{p.data.name}</span>
                  <span className="cts-muted">
                    · {p.data.card ? "product card" : p.data.imageId ? "thumbnail (no card yet)" : "no image"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="cts-modal-foot">
          <span className="cts-muted cts-small">You pick the platform and write the caption next.</span>
          <span className="cts-spacer" />
          <button type="button" className="cts-btn secondary" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="cts-btn primary"
            onClick={() => {
              close();
              ws.go({ page: "post", id: "new", lookId: look.id, images: chosen });
            }}
          >
            <Check size={16} /> Create post
          </button>
        </footer>
      </section>
    </div>
  );
}
