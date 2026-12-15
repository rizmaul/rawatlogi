import { ArrowRight, BookOpen, CalendarDays, Package, PenLine, Plus } from "lucide-react";
import { ProductCard } from "../components/ProductCard";
import type { Workspace } from "../hooks/useWorkspace";

export function OverviewPage({ workspace }: { workspace: Workspace }) {
  const { state, setModal, openProduct, navigate, newPost, approved, postCard } = workspace;
  const upcoming = state.posts
    .filter((p) => p.data.scheduledAt && p.data.status !== "published")
    .sort((a, b) => a.data.scheduledAt!.localeCompare(b.data.scheduledAt!))
    .slice(0, 5);
  const stats = [
    [state.products.length, "Products", Package, "products"],
    [approved, "Approved claims", BookOpen, "research"],
    [state.posts.filter((p) => p.data.status === "draft").length, "Drafts", PenLine, "studio"],
    [upcoming.length, "Scheduled", CalendarDays, "calendar"],
  ] as const;
  const steps = [
    [state.products.length > 0, "Add a product with its affiliate link"],
    [approved > 0, "Save and approve evidence for its claims"],
    [state.posts.length > 0, "Write X and Threads posts that cite that evidence"],
  ] as const;
  return (
    <>
      <section className="rl-hero">
        <p className="rl-eyebrow">Evidence-based affiliate studio</p>
        <h1>
          Rawat kulit, <em>pakai bukti</em>
        </h1>
        <p className="rl-lede">
          Keep products, the research behind each claim, and the X and Threads posts that cite it in one place.
        </p>
        <div className="rl-actions">
          <button className="primary" onClick={() => setModal({ kind: "product" })}>
            <Plus size={16} /> Add product
          </button>
          <button className="secondary" disabled={!state.products.length} onClick={() => newPost()}>
            <PenLine size={15} /> Write a post
          </button>
        </div>
      </section>
      <section className="stats rl-stats">
        {stats.map(([n, label, Icon, dest]) => (
          <button className="stat" key={label} onClick={() => navigate(dest)}>
            <Icon size={16} />
            <strong>{n}</strong>
            <span>{label}</span>
          </button>
        ))}
      </section>
      {steps.some(([done]) => !done) && (
        <section className="panel padded rl-card">
          <h2>Getting started</h2>
          <ol className="rl-steps">
            {steps.map(([done, text]) => (
              <li key={text} className={done ? "done" : ""}>
                {text}
              </li>
            ))}
          </ol>
        </section>
      )}
      {state.products.length > 0 && (
        <>
          <div className="section-title">
            <h2>
              Recent products <span className="count">{state.products.length}</span>
            </h2>
            <button className="text-btn" onClick={() => navigate("products")}>
              Catalog <ArrowRight size={15} />
            </button>
          </div>
          <div className="data-list">
            {state.products.slice(0, 5).map((p) => (
              <ProductCard key={p.id} record={p} state={state} onClick={() => openProduct(p.id)} />
            ))}
          </div>
        </>
      )}
      {upcoming.length > 0 && (
        <>
          <div className="section-title">
            <h2>Coming up</h2>
            <button className="text-btn" onClick={() => navigate("calendar")}>
              Calendar <ArrowRight size={15} />
            </button>
          </div>
          <div className="data-list">{upcoming.map(postCard)}</div>
        </>
      )}
    </>
  );
}
