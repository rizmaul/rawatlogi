import { Check, Copy, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { aestheticKeys, aesthetics, brandHashtags, series, seriesKeys } from "../../../../shared/copytheirstyle/brand";
import {
  fromJakarta,
  jakartaInput,
  platformLabels,
  platforms,
  postSchema,
  MAX_LOOK_IMAGES_IN_POST,
  MAX_POST_IMAGES,
  type Platform,
  type Post,
} from "../../../../shared/copytheirstyle/model";
import type { PostDetail } from "../../../../shared/copytheirstyle/views";
import { api, qs, type Route } from "../lib";
import { useView } from "../useView";
import { blankCaption, CaptionEditor, type Caption } from "../components/CaptionEditor";
import type { Workspace } from "../useWorkspace";
import { PostImages } from "../components/PostImages";
import { DeleteButton } from "../components/Selection";
import { Empty, Field, Link, PlatformBadge, StatusTag, Tag, Thumb, useCopy } from "../components/ui";

type CaptionResult = {
  title: string;
  headline: string;
  pinterestLink: string;
  aesthetic: Post["aesthetic"];
  series: Post["series"];
  warnings: string[];
  captions: Partial<Record<Platform, string[]>>;
  issues: string[];
};
const hasText = (c: Caption) => c.segments.some((s) => s.trim()) || !!c.headline.trim();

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

type PostRoute = Extract<Route, { page: "post" }>;

/**
 * Loads the post with its look and linked products (/details/posts/:id). A new post loads what it
 * starts from instead: /details/posts/new?look=…&product=….
 */
export function PostPage({ ws, route }: { ws: Workspace; route: PostRoute }) {
  const isNew = route.id === "new";
  const path = "/details/posts/" + (isNew ? "new" + qs({ look: route.lookId, product: route.productId }) : encodeURIComponent(route.id));
  const view = useView<PostDetail>(ws, path);
  if (view.loading) return <p className="cts-muted">Loading post…</p>;
  if (view.error && !view.notFound && !view.data) return <p className="cts-muted">{view.error}</p>;
  if (!view.data || view.notFound || (!isNew && !view.data.post))
    return (
      <section className="cts-card">
        <Empty title={isNew ? "Look or product not found" : "Post not found"} action={<Link className="cts-btn secondary" to={{ page: "studio" }} go={ws.go}>Back to writing</Link>}>
          It may have been deleted.
        </Empty>
      </section>
    );
  return <PostEditor ws={ws} route={route} detail={view.data} />;
}

function PostEditor({ ws, route, detail }: { ws: Workspace; route: PostRoute; detail: PostDetail }) {
  const isNew = route.id === "new";
  const record = detail.post ?? undefined;
  const byId = new Map(detail.products.map((p) => [p.id, p]));
  const [data, setData] = useState<Post>(() => {
    if (record) return { ...blankPost, ...record.data };
    const look = detail.look ?? undefined;
    const productIds = look
      ? [...new Set(look.data.pieces.map((p) => p.productId).filter((id) => byId.has(id)))]
      : route.productId && byId.has(route.productId)
        ? [route.productId]
        : [];
    // The chosen look images, then each linked product's card (or its thumbnail when it has no card).
    const lookImages = new Set((look?.data.generatedImages ?? []).map((g) => g.imageId));
    const chosen = (route.images ?? []).filter((id) => lookImages.has(id)).slice(0, MAX_LOOK_IMAGES_IN_POST);
    const productImages = productIds.map((id) => {
      const product = byId.get(id)!.data;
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
  // Captions per platform. A saved post edits its own platform; a new post can tick several platforms
  // and is saved as one post per platform, sharing images, products, schedule and status.
  const [chosen, setChosen] = useState<Platform[]>(() => (record ? [record.data.platform] : []));
  const [captions, setCaptions] = useState<Record<Platform, Caption>>(() => {
    const all = Object.fromEntries(platforms.map((p) => [p, blankCaption])) as Record<Platform, Caption>;
    if (record) {
      const d = { ...blankPost, ...record.data };
      all[d.platform] = { segments: d.segments, segmentImages: d.segmentImages, headline: d.headline, linkUrl: d.linkUrl };
    }
    return all;
  });
  const [guidance, setGuidance] = useState("");
  const [writing, setWriting] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(0);
  const copy = useCopy(ws.setNotice, setError);
  const readOnly = record?.data.status === "published";
  const set = <K extends keyof Post>(key: K, value: Post[K]) => setData((d) => ({ ...d, [key]: value }));
  const look = data.lookId && detail.look?.id === data.lookId ? detail.look : undefined;
  const linked = data.productIds.map((id) => byId.get(id)).filter((p) => !!p);
  const links = linked.map((p) => ({ name: p!.data.name, url: p!.data.affiliateUrl })).filter((l) => !!l.url);
  const hashtags = brandHashtags(data).join(" ");
  const ordered = platforms.filter((p) => chosen.includes(p));
  const setCaption = (p: Platform, next: Caption) => setCaptions((all) => ({ ...all, [p]: next }));
  const onBusy = (b: boolean) => setUploading((n) => n + (b ? 1 : -1));
  const toggle = (p: Platform) => setChosen((list) => (list.includes(p) ? list.filter((x) => x !== p) : [...list, p]));

  /** The post saved for one platform: the shared fields plus that platform's caption. */
  function postFor(p: Platform): Post {
    const c = captions[p];
    const segmentImages = c.segmentImages.slice(0, c.segments.length);
    while (segmentImages.length && segmentImages[segmentImages.length - 1] === null) segmentImages.pop();
    return {
      ...data,
      platform: p,
      segments: c.segments,
      segmentImages,
      headline: p === "pinterest" ? c.headline : "",
      linkUrl: p === "pinterest" ? c.linkUrl : "",
    };
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!ordered.length) return setError("Tick at least one platform.");
    const parsed = ordered.map((p) => ({ p, result: postSchema.safeParse(postFor(p)) }));
    const bad = parsed.filter((x) => !x.result.success);
    if (bad.length)
      return setError(
        bad.map((x) => `${platformLabels[x.p]}: ${x.result.error!.issues.map((i) => i.message).join(", ")}`).join(" · "),
      );
    if (record) {
      try {
        await ws.save("post", parsed[0].result.data!, record);
      } catch (err) {
        setError((err as Error).message);
      }
      return;
    }
    const saved: { p: Platform; id: string }[] = [];
    for (const { p, result } of parsed) {
      try {
        saved.push({ p, id: (await ws.save("post", result.data!)).id });
      } catch (err) {
        // Keep the unsaved platforms ticked so pressing Save again only saves those.
        setChosen((list) => list.filter((x) => !saved.some((s) => s.p === x)));
        return setError(
          (saved.length ? `Saved ${saved.map((s) => platformLabels[s.p]).join(", ")}. ` : "") +
            `${platformLabels[p]} was not saved: ${(err as Error).message}`,
        );
      }
    }
    if (saved.length === 1) return ws.go({ page: "post", id: saved[0].id });
    ws.setNotice(`${saved.length} posts saved: ${saved.map((s) => platformLabels[s.p]).join(", ")}`);
    ws.go({ page: "studio" });
  }

  async function writeCaptions() {
    setError("");
    setIssues([]);
    const filled = ordered.filter((p) => hasText(captions[p]));
    if (filled.length && !confirm(`Replace the captions you already have for ${filled.map((p) => platformLabels[p]).join(", ")}?`)) return;
    setWriting(true);
    try {
      const result = await api<CaptionResult>("/captions", {
        lookId: data.lookId,
        productIds: data.productIds,
        platforms: ordered,
        title: data.title,
        aesthetic: data.aesthetic,
        series: data.series,
        guidance: guidance.trim(),
      });
      setCaptions((all) => {
        const next = { ...all };
        for (const p of ordered) {
          const segments = result.captions[p]?.length ? result.captions[p]! : [""];
          next[p] = {
            segments,
            segmentImages: all[p].segmentImages.slice(0, segments.length),
            headline: p === "pinterest" ? result.headline || all[p].headline : all[p].headline,
            linkUrl: p === "pinterest" ? result.pinterestLink || all[p].linkUrl : all[p].linkUrl,
          };
        }
        return next;
      });
      setData((d) => ({
        ...d,
        title: d.title.trim() ? d.title : result.title || d.title,
        aesthetic: d.aesthetic ?? result.aesthetic,
        series: d.series ?? result.series,
        warnings: [...new Set([...d.warnings, ...result.warnings])].slice(0, 30),
      }));
      setIssues(result.issues);
      ws.setNotice(`Captions written for ${ordered.map((p) => platformLabels[p]).join(", ")}. Review them before saving.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWriting(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">
            {record ? `${platformLabels[data.platform]} post` : "New post"}
            {look ? " · " + look.data.title : ""}
          </p>
          <h1>{data.title || "New post"}</h1>
          {record && <StatusTag status={record.data.status} />}
        </div>
        <div className="cts-actions">
          {record && (
            <button type="button" className="cts-btn secondary" onClick={() => copy(captions[data.platform].segments.join("\n\n"))}>
              <Copy size={15} /> Copy text
            </button>
          )}
          {record && !readOnly && (
            <DeleteButton ws={ws} kind="post" id={record.id} name={record.data.title} done={() => ws.go({ page: "studio" })} />
          )}
          {!readOnly && (
            <button type="submit" className="cts-btn primary" disabled={ws.busy || writing || uploading > 0 || !ordered.length}>
              <Check size={16} /> {record || ordered.length < 2 ? "Save post" : `Save ${ordered.length} posts`}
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
          <div className="cts-col">
            <section className="cts-card">
              {isNew && (
                <fieldset className="cts-platform-picks">
                  <legend className="cts-label">Platforms</legend>
                  <p className="cts-muted cts-small">Tick every platform to post on. Each gets its own caption and is saved as its own post.</p>
                  <div className="cts-chips">
                    {platforms.map((p) => (
                      <label key={p} className={"cts-chip cts-check-chip" + (chosen.includes(p) ? " on" : "")}>
                        <input type="checkbox" checked={chosen.includes(p)} onChange={() => toggle(p)} />
                        {platformLabels[p]}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <Field label="Internal title">
                <input required value={data.title} onChange={(e) => set("title", e.target.value)} />
              </Field>
              {!readOnly && ordered.length > 0 && (
                <div className="cts-write-captions">
                  <Field label="Direction for Gemini · optional" hint="For example: focus on the blazer, mention it works for kondangan.">
                    <input maxLength={1000} value={guidance} onChange={(e) => setGuidance(e.target.value)} />
                  </Field>
                  <button
                    type="button"
                    className="cts-btn secondary"
                    disabled={writing || !data.productIds.length}
                    title={data.productIds.length ? undefined : "Link products first: create the post from a look"}
                    onClick={writeCaptions}
                  >
                    <Sparkles size={15} /> {writing ? "Writing captions…" : ordered.length > 1 ? `Create captions (${ordered.length})` : "Create captions"}
                  </button>
                  {!data.productIds.length && <p className="cts-muted cts-small">Captions need linked products. Create the post from a look.</p>}
                </div>
              )}
              {issues.length > 0 && (
                <div className="cts-banner" role="status">
                  <strong>Check these before saving:</strong>
                  <ul>
                    {issues.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
              )}
              {isNew && !ordered.length && <p className="cts-muted">Tick a platform above to write its caption.</p>}
            </section>
            {ordered.map((p) => (
              <section key={p} className={"cts-card cts-caption-card" + (isNew ? " is-" + p : "")} aria-label={`${platformLabels[p]} caption`}>
                <CaptionEditor
                  platform={p}
                  value={captions[p]}
                  onChange={(next) => setCaption(p, next)}
                  links={links}
                  hashtags={hashtags}
                  copy={copy}
                  onBusy={onBusy}
                  heading={isNew}
                />
              </section>
            ))}
          </div>
          <section className="cts-card">
            <PostImages
              images={data.images}
              title={data.title}
              onChange={(images) => set("images", images)}
              onBusy={onBusy}
              fail={setError}
            />
            <h2 className="cts-gap">Products</h2>
            <p className="cts-muted cts-small">
              {look ? (
                <>
                  From the look{" "}
                  <Link to={{ page: "look", id: look.id }} go={ws.go}>
                    {look.data.title}
                  </Link>
                  . Only these products' affiliate links may appear in the post.
                </>
              ) : (
                "Only these products' affiliate links may appear in the post."
              )}
            </p>
            {linked.length > 0 ? (
              <ul className="cts-plain cts-linked-products">
                {linked.map((p) => (
                  <li key={p!.id} className="cts-row-inline">
                    <Thumb imageId={p!.data.imageId} label={p!.data.name} size="sm" />
                    <Link to={{ page: "product", id: p!.id }} go={ws.go}>
                      {p!.data.name}
                    </Link>
                    {!p!.data.confirmed && <Tag tone="warn">to check</Tag>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cts-muted">
                No products linked. To link products, open a look and use <strong>Create a post</strong>: the post gets the products of its pieces.
              </p>
            )}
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
