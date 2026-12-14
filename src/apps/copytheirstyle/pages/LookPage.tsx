import { ArrowDown, ArrowUp, Check, PenLine, Plus, Trash2, Wand2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { aestheticKeys, aesthetics, matchLevels } from "../../../../shared/copytheirstyle/brand";
import { lookSchema, type Look, type Piece } from "../../../../shared/copytheirstyle/model";
import { rupiah } from "../lib";
import type { Workspace } from "../useWorkspace";
import { Empty, Field, ImagePicker, Link, PlatformBadge, StatusTag, Tag, Thumb } from "../components/ui";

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
};
const blankPiece: Piece = { piece: "", productId: "", match: "similar", note: "" };

export function LookPage({ ws, id }: { ws: Workspace; id: string }) {
  const record = id === "new" ? undefined : ws.look(id);
  const [data, setData] = useState<Look>(record?.data ?? blankLook);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  if (id !== "new" && !record)
    return (
      <section className="cts-card">
        <Empty title="Look not found" action={<Link className="cts-btn secondary" to={{ page: "looks" }} go={ws.go}>Back to looks</Link>}>
          It may have been deleted.
        </Empty>
      </section>
    );
  const set = <K extends keyof Look>(key: K, value: Look[K]) => setData((d) => ({ ...d, [key]: value }));
  const setPiece = (i: number, change: Partial<Piece>) => set("pieces", data.pieces.map((p, j) => (j === i ? { ...p, ...change } : p)));
  const movePiece = (i: number, by: number) => {
    const next = [...data.pieces];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set("pieces", next);
  };
  const dirty = JSON.stringify(data) !== JSON.stringify(record?.data ?? blankLook);
  const total = data.pieces.reduce((sum, p) => sum + (ws.product(p.productId)?.data.price ?? 0), 0);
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
  async function remove() {
    if (record && (await ws.remove("look", record.id).catch(() => false))) ws.go({ page: "looks" });
  }
  const posts = record ? ws.state.posts.filter((p) => p.data.lookId === record.id) : [];
  const sessions = record ? ws.state.sessions.filter((s) => s.lookId === record.id) : [];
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
              <Link className="cts-btn secondary" to={{ page: "newSession", kind: "styling", lookId: record.id, productId: "" }} go={ws.go}>
                <Wand2 size={15} /> Find pieces with AI
              </Link>
              <Link className="cts-btn secondary" to={{ page: "newSession", kind: "writing", lookId: record.id, productId: "" }} go={ws.go}>
                <PenLine size={15} /> Write posts
              </Link>
            </>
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
              const product = ws.product(piece.productId);
              return (
                <li key={i} className="cts-piece">
                  <div className="cts-piece-head">
                    <Thumb imageId={product?.data.imageId ?? null} label={piece.piece || "?"} size="sm" />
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
                      <select value={piece.productId} onChange={(e) => setPiece(i, { productId: e.target.value })}>
                        <option value="">No product yet</option>
                        {ws.state.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.data.name}
                            {p.data.variant ? ` (${p.data.variant})` : ""}
                          </option>
                        ))}
                      </select>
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
              <h2 className="cts-gap">Sessions & posts</h2>
              {sessions.length + posts.length === 0 && <p className="cts-muted">Nothing yet. Use "Find pieces with AI" or "Write posts".</p>}
              <ul className="cts-plain">
                {sessions.map((s) => (
                  <li key={s.id} className="cts-row-inline">
                    <Tag tone={s.kind === "styling" ? "sage" : "clay"}>{s.kind}</Tag>
                    <Link to={{ page: "session", id: s.id }} go={ws.go}>
                      {s.topic.title}
                    </Link>
                    <span className="cts-muted">{s.status.replace("_", " ")}</span>
                  </li>
                ))}
                {posts.map((p) => (
                  <li key={p.id} className="cts-row-inline">
                    <PlatformBadge platform={p.data.platform} />
                    <Link to={{ page: "post", id: p.id }} go={ws.go}>
                      {p.data.title}
                    </Link>
                    <StatusTag status={p.data.status} />
                  </li>
                ))}
              </ul>
              <button type="button" className="cts-btn text danger cts-gap" onClick={remove}>
                <Trash2 size={14} /> Delete look
              </button>
            </>
          )}
        </section>
      </div>
    </form>
  );
}
