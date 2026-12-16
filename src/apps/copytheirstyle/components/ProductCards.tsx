// Product card UI: the background pass that draws missing or out-of-date cards, and the card panel
// on the product page with Regenerate and Download.
import { Download, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Product, RecordItem } from "../../../../shared/copytheirstyle/model";
import { imageUrl } from "../lib";
import { cardStatus, saveProductCard } from "../productCard";
import type { Workspace } from "../useWorkspace";

/**
 * Draws a card for every product with a photo whose card is missing or out of date, one at a time.
 * Covers products added in the form, by the LLM over MCP, or by import: their cards appear the next
 * time the dashboard is open. Each product version is tried once, so a failure cannot loop.
 */
export function ProductCardSync({ ws }: { ws: Workspace }) {
  const tried = useRef(new Set<string>());
  const running = useRef(false);
  useEffect(() => {
    if (running.current || ws.loading || !ws.online) return;
    const editing = ws.productModal?.record?.id;
    const todo = ws.state.products.filter((p) => {
      const status = cardStatus(p.data, ws.brandName(p));
      return (status === "missing" || status === "stale") && p.id !== editing && !tried.current.has(p.id + ":" + p.version);
    });
    if (!todo.length) return;
    running.current = true;
    (async () => {
      let drawn = 0;
      for (const p of todo) {
        tried.current.add(p.id + ":" + p.version);
        try {
          if (await saveProductCard(p, ws.brandName(p))) drawn++;
        } catch (e) {
          console.warn(`Product card for ${p.id} failed:`, (e as Error).message);
        }
      }
      running.current = false;
      if (drawn) {
        ws.setNotice(`Drew ${drawn} product card${drawn === 1 ? "" : "s"}`);
        await ws.refresh();
      }
    })();
  }, [ws.state, ws.loading, ws.online, ws.productModal]);
  return null;
}

export function ProductCardPanel({ ws, record }: { ws: Workspace; record: RecordItem<Product> }) {
  const [busy, setBusy] = useState(false);
  const status = cardStatus(record.data, ws.brandName(record));
  const card = record.data.card;
  async function regenerate() {
    setBusy(true);
    ws.setError("");
    try {
      if (await saveProductCard(record, ws.brandName(record))) ws.setNotice("Product card redrawn");
      else ws.setError("The product changed while drawing. Press Regenerate again.");
      await ws.refresh();
    } catch (e) {
      ws.setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="cts-card cts-gap">
      <div className="cts-row-inline between">
        <h2>Product card</h2>
        <span className="cts-row-inline">
          {card && (
            <a className="cts-btn secondary" href={imageUrl(card.imageId)} download={`card-${record.data.name.slice(0, 40)}`}>
              <Download size={15} /> Download
            </a>
          )}
          <button type="button" className="cts-btn secondary" disabled={busy || status === "no-photo"} onClick={regenerate}>
            <RefreshCw size={15} /> {busy ? "Drawing…" : "Regenerate"}
          </button>
        </span>
      </div>
      <p className="cts-muted">
        {status === "no-photo"
          ? "Add a product photo and the card is drawn automatically."
          : status === "stale"
            ? "Out of date: the name, brand, price, description or photo changed. It is redrawn automatically, or press Regenerate."
            : status === "missing"
              ? "Not drawn yet. It is drawn automatically, or press Regenerate."
              : "The photo with name, brand, price and short description, 9:16. Post it with the looks that use this product."}
      </p>
      {card && (
        <a href={imageUrl(card.imageId)} target="_blank" rel="noreferrer" className="cts-card-preview">
          <img src={imageUrl(card.imageId)} alt={`Product card for ${record.data.name}`} />
        </a>
      )}
    </section>
  );
}
