import { ArrowRight, CalendarDays, Package, PenLine, Plus, Sparkles } from "lucide-react";
import type { Workspace } from "../useWorkspace";
import { Link } from "../components/ui";
import { LookTile } from "./LooksPage";
import { PostRow } from "./StudioPage";

export function OverviewPage({ ws }: { ws: Workspace }) {
  // The workspace loads /summary (counts, next posts, recent looks) and reloads it after changes.
  const summary = ws.summary;
  if (!summary) return <p className="cts-muted">Loading…</p>;
  const { counts, upcoming, recentLooks } = summary;
  const stats = [
    [counts.looks, "Looks", Sparkles, "looks"],
    [counts.products, "Products", Package, "products"],
    [counts.drafts, "Drafts", PenLine, "studio"],
    [counts.scheduled, "Scheduled", CalendarDays, "calendar"],
  ] as const;
  const steps = [
    [counts.products > 0, "Add products from TikTok Shop, Shopee or another marketplace"],
    [counts.looks > 0, "Save a look to copy and link its pieces"],
    [counts.posts > 0, "Write posts for X, Threads, Facebook, Pinterest and TikTok"],
  ] as const;
  return (
    <>
      <section className="cts-hero">
        <p className="cts-eyebrow">Gayanya bisa kamu tiru</p>
        <h1>
          Copy their <em>style</em>
        </h1>
        <p className="cts-lede">Break down looks people love, match each piece to a product you can link, and write the posts.</p>
        <div className="cts-actions">
          <Link className="cts-btn primary" to={{ page: "look", id: "new" }} go={ws.go}>
            <Plus size={16} /> New look
          </Link>
          <button className="cts-btn secondary" onClick={() => ws.setProductModal({})}>
            <Package size={15} /> Add product
          </button>
        </div>
      </section>
      <section className="cts-stats">
        {stats.map(([n, label, Icon, page]) => (
          <Link key={label} className="cts-stat" to={{ page } as const} go={ws.go}>
            <Icon size={16} aria-hidden />
            <strong>{n}</strong>
            <span>{label}</span>
          </Link>
        ))}
      </section>
      {steps.some(([done]) => !done) && (
        <section className="cts-card">
          <h2>Getting started</h2>
          <ol className="cts-steps">
            {steps.map(([done, text]) => (
              <li key={text} className={done ? "done" : ""}>
                {text}
              </li>
            ))}
          </ol>
        </section>
      )}
      {recentLooks.length > 0 && (
        <>
          <div className="cts-section-head">
            <h2>Recent looks</h2>
            <Link className="cts-btn text" to={{ page: "looks" }} go={ws.go}>
              All looks <ArrowRight size={14} />
            </Link>
          </div>
          <div className="cts-tiles">
            {recentLooks.map((l) => (
              <LookTile key={l.id} ws={ws} look={l} />
            ))}
          </div>
        </>
      )}
      {upcoming.length > 0 && (
        <>
          <div className="cts-section-head">
            <h2>Coming up</h2>
            <Link className="cts-btn text" to={{ page: "calendar" }} go={ws.go}>
              Calendar <ArrowRight size={14} />
            </Link>
          </div>
          <div className="cts-list">
            {upcoming.map((p) => (
              <PostRow key={p.id} ws={ws} post={p} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
