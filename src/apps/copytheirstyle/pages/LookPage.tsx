import { ArrowDown, ArrowUp, Check, PenLine, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { aestheticKeys, aesthetics, matchLevels } from "../../../../shared/copytheirstyle/brand";
import { lookSchema, type Look, type Piece, type Product, type RecordItem } from "../../../../shared/copytheirstyle/model";
import type { LookDetail } from "../../../../shared/copytheirstyle/views";
import { useView } from "../useView";
import { ProductPicker } from "../components/ProductPicker";
import { rupiah } from "../lib";
import type { Workspace } from "../useWorkspace";
import { DeleteButton } from "../components/Selection";
import { LookImages, type PieceProduct } from "../components/LookImages";
import { CreatePostModal } from "../components/CreatePostModal";
import { AskLLM, Empty, Field, ImagePicker, Link, PlatformBadge, StatusTag, Tag, Thumb } from "../components/ui";
import { PagedList } from "../components/Pager";

const blankLook: Look = {
  title: "",
  inspiration: "",
  sourceUrl: "",
  imageId: null,
  aesthetic: null,
  occasion: "",
  description: "",
  pieces: [],
  approved: false,
  generatedImages: [],
};
// Looks saved before image generation have no generatedImages field.
const normalize = (look?: Look): Look => (look ? { ...blankLook, ...look } : blankLook);
const blankPiece: Piece = { piece: "", productId: "", match: "similar", note: "" };

const lean = (p: RecordItem<Product>): PieceProduct => ({
  id: p.id,
  name: p.data.name,
  variant: p.data.variant ?? "",
  imageId: p.data.imageId,
  price: p.data.price,
});

/** Loads the look with its linked products and posts (/details/looks/:id), then shows the editor. */
export function LookPage({ ws, id }: { ws: Workspace; id: string }) {
  const view = useView<LookDetail>(ws, id === "new" ? null : "/details/looks/" + encodeURIComponent(id));
  if (id !== "new") {
    if (view.loading) return <p className="cts-muted">Loading look…</p>;
    if (view.error && !view.notFound && !view.data) return <p className="cts-muted">{view.error}</p>;
    if (!view.data || view.notFound)
      return (
        <section className="cts-card">
          <Empty title="Look not found" action={<Link className="cts-btn secondary" to={{ page: "looks" }} go={ws.go}>Back to looks</Link>}>
            It may have been deleted.
          </Empty>
        </section>
      );
  }
  return <LookEditor ws={ws} detail={id === "new" ? undefined : view.data} />;
}

function LookEditor({ ws, detail }: { ws: Workspace; detail?: LookDetail }) {
  const record = detail?.look;
  const [data, setData] = useState<Look>(normalize(record?.data));
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);
  // Products this editor knows about: the saved links, plus any picked since.
  const [picked, setPicked] = useState<Record<string, PieceProduct>>({});
  const known = useMemo(() => ({ ...picked, ...Object.fromEntries((detail?.products ?? []).map((p) => [p.id, lean(p)])) }), [picked, detail]);
  const product = (id: string): PieceProduct | undefined => (id ? known[id] : undefined);
  const set = <K extends keyof Look>(key: K, value: Look[K]) => setData((d) => ({ ...d, [key]: value }));
  const setPiece = (i: number, change: Partial<Piece>) => set("pieces", data.pieces.map((p, j) => (j === i ? { ...p, ...change } : p)));
  const movePiece = (i: number, by: number) => {
    const next = [...data.pieces];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set("pieces", next);
  };
  const dirty = JSON.stringify(data) !== JSON.stringify(normalize(record?.data));
  const total = data.pieces.reduce((sum, p) => sum + (product(p.productId)?.price ?? 0), 0);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const parsed = lookSchema.safeParse(data);
    if (!parsed.success) return setError(parsed.error.issues.map((i) => i.message).join(" · "));
    try {
      const saved = await ws.save("look", parsed.data, record);
      if (!record) ws.go({ page: "look", id: saved.id });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  const posts = detail?.posts ?? [];
  return (
    <form onSubmit={submit}>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Look to copy</p>
          <h1>{record ? data.title || "Untitled look" : "New look"}</h1>
        </div>
        <div className="cts-actions">
          {record && (
            <>
              <AskLLM
                label="Ask LLM to find pieces"
                text={`Use the copytheirstyle MCP: call get_styling_brief for look ${record.id} ("${data.title}"), break it into pieces and match catalogue products, show me the result, then save the pieces I accept with update_look.`}
                notify={ws.setNotice}
                fail={ws.setError}
              />
              <button
                type="button"
                className="cts-btn secondary"
                disabled={dirty}
                title={dirty ? "Save your changes first" : undefined}
                onClick={() => setCreatingPost(true)}
              >
                <PenLine size={15} /> Create a post
              </button>
              <AskLLM
                label="Ask LLM to write posts"
                text={`Use the copytheirstyle MCP: call get_writing_brief for look ${record.id} ("${data.title}"), write drafts for all five platforms following its guidelines and budgets, then call save_drafts with lookId ${record.id}.`}
                notify={ws.setNotice}
                fail={ws.setError}
              />
            </>
          )}
          {record && (
            <DeleteButton
              ws={ws}
              kind="look"
              id={record.id}
              name={record.data.title}
              done={() => ws.go({ page: "looks" })}
              disabled={posts.length > 0}
              title={posts.length ? "This look has posts. Delete them first (Writing → Select)." : undefined}
            />
          )}
          <button type="submit" className="cts-btn primary" disabled={ws.busy || uploading || (!!record && !dirty)}>
            <Check size={16} /> {record ? "Save changes" : "Save look"}
          </button>
        </div>
      </div>
      {error && (
        <div role="alert" className="cts-banner error">
          {error}
        </div>
      )}
      <div className="cts-split">
        <section className="cts-card">
          <h2>The look</h2>
          <Field label="Title">
            <input required value={data.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Airport look: cream knit + wide jeans" />
          </Field>
          <Field label="Inspiration" hint="Who wore it, and where or when. Shown in posts as written, so keep it factual.">
            <input value={data.inspiration} onChange={(e) => set("inspiration", e.target.value)} placeholder="e.g. Street style, Jakarta Fashion Week 2026" />
          </Field>
          <Field label="Where you saw it · optional">
            <input type="url" value={data.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} placeholder="https://…" />
          </Field>
          <div className="cts-grid2">
            <Field label="Style">
              <select value={data.aesthetic ?? ""} onChange={(e) => set("aesthetic", (e.target.value || null) as Look["aesthetic"])}>
                <option value="">Not set</option>
                {aestheticKeys.map((k) => (
                  <option key={k} value={k}>
                    {aesthetics[k].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Occasion">
              <input value={data.occasion} onChange={(e) => set("occasion", e.target.value)} placeholder="Kantor, kondangan, liburan…" />
            </Field>
          </div>
          <Field label="What they wore and why it works" hint="The AI can't see the photo, so describe each piece, colour and fit.">
            <textarea rows={6} value={data.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <ImagePicker
            label="Reference image · internal only"
            imageId={data.imageId}
            onChange={(id) => set("imageId", id)}
            onBusy={setUploading}
            hint="For your reference. It's someone else's photo, so it is never used in posts."
          />
        </section>
        <section className="cts-card">
          <div className="cts-row-inline between">
            <h2>Pieces</h2>
            {total > 0 && <span className="cts-muted">Total ≈ {rupiah(total)}</span>}
          </div>
          {data.pieces.length === 0 && <p className="cts-muted">List each piece (top, bottom, shoes, bag, accessories) and link the product that recreates it.</p>}
          <ol className="cts-pieces">
            {data.pieces.map((piece, i) => {
              const linked = product(piece.productId);
              return (
                <li key={i} className="cts-piece">
                  <div className="cts-piece-head">
                    <Thumb imageId={linked?.imageId ?? null} label={piece.piece || "?"} size="sm" />
                    <input aria-label={`Piece ${i + 1}`} value={piece.piece} onChange={(e) => setPiece(i, { piece: e.target.value })} placeholder="e.g. Cream cable-knit sweater" />
                    <button type="button" className="cts-icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => movePiece(i, -1)}>
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" className="cts-icon-btn" aria-label="Move down" disabled={i === data.pieces.length - 1} onClick={() => movePiece(i, 1)}>
                      <ArrowDown size={14} />
                    </button>
                    <button type="button" className="cts-icon-btn" aria-label="Remove piece" onClick={() => set("pieces", data.pieces.filter((_, j) => j !== i))}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="cts-grid2">
                    <Field label="Product">
                      <ProductPicker
                        ws={ws}
                        label={`Product for piece ${i + 1}`}
                        current={linked ? linked.name + (linked.variant ? ` (${linked.variant})` : "") : piece.productId ? "Linked product" : ""}
                        onPick={(o) => {
                          if (o) setPicked((m) => ({ ...m, [o.id]: { id: o.id, name: o.name, variant: o.variant, imageId: o.imageId, price: o.price } }));
                          setPiece(i, { productId: o?.id ?? "" });
                        }}
                      />
                    </Field>
                    <Field label="Match">
                      <select value={piece.match} onChange={(e) => setPiece(i, { match: e.target.value as Piece["match"] })}>
                        {Object.entries(matchLevels).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <Field label={piece.match === "exact" ? "How you confirmed it's the same item" : "Note · optional"}>
                    <input value={piece.note} onChange={(e) => setPiece(i, { note: e.target.value })} placeholder={piece.match === "exact" ? "e.g. Brand tagged in her post" : "e.g. Same cut, lighter colour"} />
                  </Field>
                </li>
              );
            })}
          </ol>
          <button type="button" className="cts-btn secondary" disabled={data.pieces.length >= 15} onClick={() => set("pieces", [...data.pieces, blankPiece])}>
            <Plus size={15} /> Add piece
          </button>
          <label className="cts-check cts-gap">
            <input type="checkbox" checked={data.approved} onChange={(e) => set("approved", e.target.checked)} />
            <span>Approved: the description is accurate and the pieces are linked. Posts about this look can be approved.</span>
          </label>
          {record && (
            <>
              <h2 className="cts-gap">Posts</h2>
              <PagedList
                items={posts}
                label="posts"
                searchText={(p) => [p.title, p.platform, p.status, p.firstSegment]}
                empty={<p className="cts-muted">No posts yet. Ask your LLM to write them, or write one yourself in Posts.</p>}
                render={(p) => (
                  <li key={p.id} className="cts-row-inline">
                    <PlatformBadge platform={p.platform} />
                    <Link to={{ page: "post", id: p.id }} go={ws.go}>
                      {p.title}
                    </Link>
                    <StatusTag status={p.status} />
                  </li>
                )}
              />
            </>
          )}
        </section>
      </div>
      {record && (
        <LookImages
          ws={ws}
          record={record}
          data={data}
          dirty={dirty}
          product={product}
          onGenerated={(look) => setData(normalize(look.data))}
          onRemove={(imageId) => set("generatedImages", data.generatedImages.filter((g) => g.imageId !== imageId))}
        />
      )}
      {creatingPost && record && <CreatePostModal ws={ws} look={record} products={detail?.products ?? []} close={() => setCreatingPost(false)} />}
    </form>
  );
}
