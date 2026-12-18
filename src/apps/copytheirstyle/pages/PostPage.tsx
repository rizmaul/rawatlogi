import { Check, Copy, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { aestheticKeys, aesthetics, brandHashtags, series, seriesKeys } from "../../../../shared/copytheirstyle/brand";
import {
  fromJakarta,
  jakartaInput,
  limitFor,
  linksInText,
  platformLabels,
  platforms,
  postSchema,
  singleSegment,
  weightedLength,
  MAX_LOOK_IMAGES_IN_POST,
  MAX_POST_IMAGES,
  type Post,
} from "../../../../shared/copytheirstyle/model";
import type { Route } from "../lib";
import type { Workspace } from "../useWorkspace";
import { PostImages } from "../components/PostImages";
import { Empty, Field, ImagePicker, Link, PlatformBadge, StatusTag, Tag, useCopy } from "../components/ui";

const blankPost: Post = {
  lookId: "",
  productIds: [],
  title: "",
  platform: "x",
  segments: [""],
  segmentImages: [],
  images: [],
  headline: "",
  linkUrl: "",
  aesthetic: null,
  series: null,
  status: "draft",
  scheduledAt: null,
  publishedUrl: "",
  publishedAt: null,
  warnings: [],
};

export function PostPage({ ws, route }: { ws: Workspace; route: Extract<Route, { page: "post" }> }) {
  const isNew = route.id === "new";
  const record = isNew ? undefined : ws.state.posts.find((p) => p.id === route.id);
  const [data, setData] = useState<Post>(() => {
    if (record) return { ...blankPost, ...record.data };
    const look = route.lookId ? ws.look(route.lookId) : undefined;
    const productIds = look
      ? [...new Set(look.data.pieces.map((p) => p.productId).filter((id) => !!ws.product(id)))]
      : route.productId && ws.product(route.productId)
        ? [route.productId]
        : [];
    // The chosen look images, then each linked product's card (or its thumbnail when it has no card).
    const lookImages = new Set((look?.data.generatedImages ?? []).map((g) => g.imageId));
    const chosen = (route.images ?? []).filter((id) => lookImages.has(id)).slice(0, MAX_LOOK_IMAGES_IN_POST);
    const productImages = productIds.map((id) => {
      const product = ws.product(id)!.data;
      return product.card?.imageId ?? product.imageId;
    });
    // Built directly, not with postSchema.parse: a new post starts with an empty title and caption,
    // which the schema rightly rejects until the user fills them in.
    return {
      ...blankPost,
      lookId: look ? look.id : "",
      productIds,
      title: look ? look.data.title : "",
      aesthetic: look?.data.aesthetic ?? null,
      scheduledAt: route.date ? fromJakarta(route.date + "T09:00") : null,
      images: [...new Set([...chosen, ...productImages].filter((id): id is string => !!id))].slice(0, MAX_POST_IMAGES),
    };
  });
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(0);
  const copy = useCopy(ws.setNotice, setError);
  if (!isNew && !record)
    return (
      <section className="cts-card">
        <Empty title="Post not found" action={<Link className="cts-btn secondary" to={{ page: "studio" }} go={ws.go}>Back to writing</Link>}>
          It may have been deleted.
        </Empty>
      </section>
    );
  const readOnly = record?.data.status === "published";
  const set = <K extends keyof Post>(key: K, value: Post[K]) => setData((d) => ({ ...d, [key]: value }));
  const setSegment = (i: number, text: string) => set("segments", data.segments.map((s, j) => (j === i ? text : s)));
  const setImage = (i: number, id: string | null) =>
    set(
      "segmentImages",
      data.segments.map((_, j) => (j === i ? id : (data.segmentImages[j] ?? null))),
    );
  const look = data.lookId ? ws.look(data.lookId) : undefined;
  const linked = data.productIds.map((id) => ws.product(id)).filter((p) => !!p);
  const single = singleSegment(data.platform);
  const hashtags = brandHashtags(data).join(" ");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const segmentImages = data.segmentImages.slice(0, data.segments.length);
    while (segmentImages.length && segmentImages[segmentImages.length - 1] === null) segmentImages.pop();
    const parsed = postSchema.safeParse({ ...data, segmentImages });
    if (!parsed.success) return setError(parsed.error.issues.map((i) => i.message).join(" · "));
    try {
      const saved = await ws.save("post", parsed.data, record);
      if (isNew) ws.go({ page: "post", id: saved.id });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function remove() {
    if (record && (await ws.remove("post", record.id).catch(() => false))) ws.go({ page: "studio" });
  }
  return (
    <form onSubmit={submit}>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">
            {platformLabels[data.platform]} post{look ? " · " + look.data.title : ""}
          </p>
          <h1>{data.title || "New post"}</h1>
          {record && <StatusTag status={record.data.status} />}
        </div>
        <div className="cts-actions">
          <button type="button" className="cts-btn secondary" onClick={() => copy(data.segments.join("\n\n"))}>
            <Copy size={15} /> Copy text
          </button>
          {!readOnly && (
            <button type="submit" className="cts-btn primary" disabled={ws.busy || uploading > 0}>
              <Check size={16} /> Save post
            </button>
          )}
        </div>
      </div>
      {error && (
        <div role="alert" className="cts-banner error">
          {error}
        </div>
      )}
      {readOnly && <div className="cts-banner">Published posts are read-only. Create a new post for a revision.</div>}
      <fieldset disabled={readOnly} className="cts-fieldset">
        <div className="cts-split wide-left">
          <section className="cts-card">
            {isNew && (
              <Field label="Platform">
                <div className="cts-chips">
                  {platforms.map((p) => (
                    <button
                      type="button"
                      key={p}
                      className={"cts-chip" + (data.platform === p ? " on" : "")}
                      onClick={() => setData((d) => ({ ...d, platform: p, segments: singleSegment(p) ? [d.segments.join("\n\n")] : d.segments }))}
                    >
                      {platformLabels[p]}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <Field label="Internal title">
              <input required value={data.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            {data.platform === "pinterest" && (
              <Field label="Pin title" hint={`${data.headline.length}/100`}>
                <input maxLength={100} value={data.headline} onChange={(e) => set("headline", e.target.value)} />
              </Field>
            )}
            {data.segments.map((text, i) => {
              const length = weightedLength(text, data.platform);
              const over = length > limitFor(data.platform);
              return (
                <div key={i} className="cts-segment">
                  <div className="cts-row-inline between">
                    <span className="cts-label">{single ? "Caption" : `Segment ${i + 1}`}</span>
                    <span className={"cts-counter" + (over ? " over" : "")}>
                      {length}/{limitFor(data.platform)}
                    </span>
                  </div>
                  <textarea rows={single ? 9 : 5} value={text} onChange={(e) => setSegment(i, e.target.value)} aria-label={single ? "Caption" : `Segment ${i + 1}`} />
                  <div className="cts-row-inline between">
                    <ImagePicker
                      label="Image"
                      imageId={data.segmentImages[i] ?? null}
                      onChange={(id) => setImage(i, id)}
                      onBusy={(b) => setUploading((n) => n + (b ? 1 : -1))}
                    />
                    <span className="cts-stack">
                      <button type="button" className="cts-btn text" onClick={() => copy(text)}>
                        <Copy size={13} /> Copy
                      </button>
                      {!single && data.segments.length > 1 && (
                        <button
                          type="button"
                          className="cts-btn text danger"
                          onClick={() => setData((d) => ({ ...d, segments: d.segments.filter((_, j) => j !== i), segmentImages: d.segmentImages.filter((_, j) => j !== i) }))}
                        >
                          <Trash2 size={13} /> Remove
                        </button>
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
            {!single && (
              <button type="button" className="cts-btn secondary" disabled={data.segments.length >= 12} onClick={() => set("segments", [...data.segments, ""])}>
                <Plus size={15} /> Add segment
              </button>
            )}
            {data.platform !== "x" && hashtags && <p className="cts-muted cts-small">Suggested hashtags: {hashtags}</p>}
            {!linksInText(data.platform) && (
              <p className="cts-muted cts-small">
                Links in {platformLabels[data.platform]} text aren't clickable.{" "}
                {data.platform === "pinterest" ? "Set the pin link below." : "Use your TikTok Shop showcase or link in bio."}
              </p>
            )}
          </section>
          <section className="cts-card">
            <PostImages
              images={data.images}
              onChange={(images) => set("images", images)}
              onBusy={(b) => setUploading((n) => n + (b ? 1 : -1))}
              fail={setError}
            />
            <h2 className="cts-gap">Products</h2>
            <p className="cts-muted cts-small">Only these products' affiliate links may appear in the post.</p>
            <div className="cts-checklist">
              {ws.state.products.map((p) => (
                <label key={p.id} className="cts-check">
                  <input
                    type="checkbox"
                    checked={data.productIds.includes(p.id)}
                    onChange={(e) => set("productIds", e.target.checked ? [...data.productIds, p.id] : data.productIds.filter((x) => x !== p.id))}
                  />
                  <span>
                    {p.data.name}
                    {!p.data.confirmed && <Tag tone="warn">to check</Tag>}
                  </span>
                </label>
              ))}
              {!ws.state.products.length && <p className="cts-muted">No products yet.</p>}
            </div>
            {linked.length > 0 && (
              <details className="cts-details">
                <summary>Affiliate links</summary>
                {linked.map((p) => (
                  <p key={p!.id} className="cts-row-inline between">
                    <span className="cts-ellipsis">{p!.data.affiliateUrl}</span>
                    <button type="button" className="cts-btn text" onClick={() => copy(p!.data.affiliateUrl)}>
                      <Copy size={13} />
                    </button>
                  </p>
                ))}
              </details>
            )}
            {data.platform === "pinterest" && (
              <Field label="Pin link">
                <select value={data.linkUrl} onChange={(e) => set("linkUrl", e.target.value)}>
                  <option value="">Not set</option>
                  {linked.map((p) => (
                    <option key={p!.id} value={p!.data.affiliateUrl}>
                      {p!.data.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <div className="cts-grid2">
              <Field label="Style">
                <select value={data.aesthetic ?? ""} onChange={(e) => set("aesthetic", (e.target.value || null) as Post["aesthetic"])}>
                  <option value="">Not set</option>
                  {aestheticKeys.map((k) => (
                    <option key={k} value={k}>
                      {aesthetics[k].label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Series">
                <select value={data.series ?? ""} onChange={(e) => set("series", (e.target.value || null) as Post["series"])}>
                  <option value="">Not set</option>
                  {seriesKeys.map((k) => (
                    <option key={k} value={k}>
                      {series[k].label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Schedule (WIB)">
              <input type="datetime-local" value={jakartaInput(data.scheduledAt)} onChange={(e) => set("scheduledAt", fromJakarta(e.target.value))} />
            </Field>
            <Field label="Status">
              <select value={data.status} onChange={(e) => set("status", e.target.value as Post["status"])}>
                <option value="draft">Draft</option>
                <option value="approved">Approved</option>
                <option value="published">Published</option>
              </select>
            </Field>
            {data.status === "published" && (
              <Field label="Published post URL">
                <input type="url" value={data.publishedUrl} onChange={(e) => set("publishedUrl", e.target.value)} placeholder="https://…" />
              </Field>
            )}
            {data.warnings.length > 0 && (
              <>
                <h3>Review notes</h3>
                <ul className="cts-warnings">
                  {data.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
                {!readOnly && (
                  <button type="button" className="cts-btn text" onClick={() => set("warnings", [])}>
                    Clear notes
                  </button>
                )}
              </>
            )}
            {record && !readOnly && (
              <button type="button" className="cts-btn text danger cts-gap" onClick={remove}>
                <Trash2 size={14} /> Delete post
              </button>
            )}
          </section>
        </div>
      </fieldset>
      {record && (
        <p className="cts-muted cts-small">
          Nothing is posted automatically. Copy the text, post it on {platformLabels[data.platform]}, then mark it published with the post URL. <PlatformBadge platform={data.platform} />
        </p>
      )}
    </form>
  );
}
