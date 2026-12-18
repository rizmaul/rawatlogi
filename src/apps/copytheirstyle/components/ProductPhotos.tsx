// The product's photos: add several, pick one, then make a white-background mockup of it (Gemini),
// set it as the thumbnail, draw the product card from it, or delete it.
import { ImagePlus, LayoutTemplate, Star, Trash2, Wand2 } from "lucide-react";
import { useRef, useState } from "react";
import { MAX_PRODUCT_IMAGES, normalizeProductImages, type Product, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { imageUrl, uploadImage } from "../lib";
import { saveProductCard } from "../productCard";
import type { Workspace } from "../useWorkspace";

export function ProductPhotos({ ws, record }: { ws: Workspace; record: RecordItem<Product> }) {
  const data = normalizeProductImages(record.data);
  const photos = data.images;
  const [selected, setSelected] = useState<string | null>(null);
  const [working, setWorking] = useState<"" | "upload" | "mockup" | "card">("");
  const input = useRef<HTMLInputElement>(null);
  const current = selected && photos.some((p) => p.imageId === selected) ? selected : null;
  const busy = !!working || ws.busy;

  async function save(changes: Partial<Product>, notice: string) {
    await ws.save("product", { ...data, ...changes }, record);
    ws.setNotice(notice);
  }
  async function add(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PRODUCT_IMAGES - photos.length;
    if (files.length > room) return ws.setError(`A product holds at most ${MAX_PRODUCT_IMAGES} photos; there is room for ${room} more.`);
    const big = [...files].find((f) => f.size > 5 * 1024 * 1024);
    if (big) return ws.setError(`"${big.name}" is larger than 5 MB.`);
    setWorking("upload");
    ws.setError("");
    const added: string[] = [];
    try {
      for (const file of files) added.push(await uploadImage(file));
      await save(
        { images: [...photos, ...added.map((imageId) => ({ imageId, source: "upload" as const }))], imageId: data.imageId ?? added[0] },
        `${added.length} photo${added.length === 1 ? "" : "s"} added`,
      );
    } catch (e) {
      for (const id of added) await fetch(imageUrl(id), { method: "DELETE" }).catch(() => {});
      ws.setError((e as Error).message);
    } finally {
      setWorking("");
      if (input.current) input.current.value = "";
    }
  }
  async function mockup(imageId: string) {
    setWorking("mockup");
    try {
      const result = await ws.mutate<{ imageId: string }>(`/products/${record.id}/mockup`, { imageId });
      setSelected(result.imageId);
      ws.setNotice("White-background mockup added");
    } catch {
      // The workspace banner shows the error.
    } finally {
      setWorking("");
    }
  }
  async function card(imageId: string) {
    setWorking("card");
    ws.setError("");
    try {
      if (await saveProductCard(record, ws.brandName(record), imageId)) ws.setNotice("Product card drawn from this photo");
      else ws.setError("The product changed while drawing. Try again.");
      await ws.refresh();
    } catch (e) {
      ws.setError((e as Error).message);
    } finally {
      setWorking("");
    }
  }
  async function remove(imageId: string) {
    if (!confirm("Delete this photo? This cannot be undone.")) return;
    const rest = photos.filter((p) => p.imageId !== imageId);
    await save({ images: rest, imageId: data.imageId === imageId ? (rest[0]?.imageId ?? null) : data.imageId }, "Photo deleted").catch(() => {});
    setSelected(null);
  }

  return (
    <section className="cts-card cts-gap">
      <div className="cts-row-inline between">
        <h2>Photos</h2>
        <span className="cts-row-inline">
          <span className="cts-muted">
            {photos.length}/{MAX_PRODUCT_IMAGES}
          </span>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => add(e.target.files)} />
          <button type="button" className="cts-btn secondary" disabled={busy || photos.length >= MAX_PRODUCT_IMAGES} onClick={() => input.current?.click()}>
            <ImagePlus size={15} /> {working === "upload" ? "Uploading…" : "Add photos"}
          </button>
        </span>
      </div>
      {photos.length === 0 ? (
        <p className="cts-muted">No photos yet. Add one or more; the first becomes the thumbnail.</p>
      ) : (
        <>
          <p className="cts-muted">Click a photo to choose what to do with it.</p>
          <ul className="cts-photo-grid" role="listbox" aria-label="Product photos">
            {photos.map((p, i) => (
              <li key={p.imageId}>
                <button
                  type="button"
                  role="option"
                  aria-selected={current === p.imageId}
                  aria-label={`Photo ${i + 1}`}
                  className={"cts-photo" + (current === p.imageId ? " on" : "")}
                  onClick={() => setSelected(current === p.imageId ? null : p.imageId)}
                >
                  <img src={imageUrl(p.imageId)} alt="" loading="lazy" />
                  <span className="cts-photo-tags">
                    {data.imageId === p.imageId && <span className="cts-tag ink">Thumbnail</span>}
                    {p.source === "mockup" && <span className="cts-tag sage">Mockup</span>}
                    {data.card?.sourceImageId === p.imageId && <span className="cts-tag plain">Card</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {current && (
            <div className="cts-photo-actions" role="toolbar" aria-label="Selected photo">
              <button type="button" className="cts-btn primary" disabled={busy || photos.length >= MAX_PRODUCT_IMAGES} onClick={() => mockup(current)}>
                <Wand2 size={15} /> {working === "mockup" ? "Making mockup… (up to a minute)" : "White-background mockup"}
              </button>
              <button type="button" className="cts-btn secondary" disabled={busy || data.imageId === current} onClick={() => save({ imageId: current }, "Thumbnail set").catch(() => {})}>
                <Star size={15} /> {data.imageId === current ? "Thumbnail" : "Set as thumbnail"}
              </button>
              <button type="button" className="cts-btn secondary" disabled={busy} onClick={() => card(current)}>
                <LayoutTemplate size={15} /> {working === "card" ? "Drawing…" : "Generate product card"}
              </button>
              <button type="button" className="cts-btn text danger" disabled={busy} onClick={() => remove(current)}>
                <Trash2 size={15} /> Delete
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
