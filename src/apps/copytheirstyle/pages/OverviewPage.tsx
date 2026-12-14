import { ArrowRight, CalendarDays, Package, PenLine, Plus, Sparkles } from "lucide-react";
import type { Workspace } from "../useWorkspace";
import { Link } from "../components/ui";
import { LookTile } from "./LooksPage";
import { PostRow } from "./StudioPage";

export function OverviewPage({ ws }: { ws: Workspace }) {
  const { state } = ws;
  const upcoming = state.posts
    .filter((p) => p.data.scheduledAt && p.data.status !== "published")
    .sort((a, b) => a.data.scheduledAt!.localeCompare(b.data.scheduledAt!))
    .slice(0, 5);
  const stats = [
    [state.looks.length, "Looks", Sparkles, "looks"],
    [state.products.length, "Products", Package, "products"],
    [state.posts.filter((p) => p.data.status === "draft").length, "Drafts", PenLine, "studio"],
    [upcoming.length, "Scheduled", CalendarDays, "calendar"],
  ] as const;
  const steps = [
    [state.products.length > 0, "Add products from TikTok Shop, Shopee or another marketplace"],
    [state.looks.length > 0, "Save a look to copy and link its pieces"],
    [state.posts.length > 0, "Write posts for X, Threads, Facebook, Pinterest and TikTok"],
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
      {state.looks.length > 0 && (
        <>
          <div className="cts-section-head">
            <h2>Recent looks</h2>
            <Link className="cts-btn text" to={{ page: "looks" }} go={ws.go}>
              All looks <ArrowRight size={14} />
            </Link>
          </div>
          <div className="cts-tiles">
            {state.looks.slice(0, 3).map((l) => (
              <LookTile key={l.id} ws={ws} id={l.id} />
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
