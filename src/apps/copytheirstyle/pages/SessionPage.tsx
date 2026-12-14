import { ExternalLink, RotateCcw, Wand2 } from "lucide-react";
import type { Piece } from "../../../../shared/copytheirstyle/model";
import type { StylingReport } from "../../../../shared/copytheirstyle/sessions";
import { dateTime } from "../lib";
import type { Workspace } from "../useWorkspace";
import { Empty, Link, PlatformBadge, StatusTag, Tag } from "../components/ui";

const search = (q: string) => [
  ["TikTok Shop", "https://www.tiktok.com/search?q=" + encodeURIComponent(q)],
  ["Shopee", "https://shopee.co.id/search?keyword=" + encodeURIComponent(q)],
  ["Tokopedia", "https://www.tokopedia.com/search?q=" + encodeURIComponent(q)],
];

export function SessionPage({ ws, id }: { ws: Workspace; id: string }) {
  const s = ws.state.sessions.find((x) => x.id === id);
  if (!s)
    return (
      <section className="cts-card">
        <Empty title="Session not found" action={<Link className="cts-btn secondary" to={{ page: "studio" }} go={ws.go}>Back to writing</Link>}>
          It may still be loading, or it was removed.
        </Empty>
      </section>
    );
  const look = s.lookId ? ws.look(s.lookId) : undefined;
  const product = s.productId ? ws.product(s.productId) : undefined;
  const report = s.kind === "styling" && s.result && "pieces" in s.result ? (s.result as StylingReport) : null;
  const postIds = s.result && "postIds" in s.result ? s.result.postIds : [];
  async function apply() {
    if (!look || !report) return;
    if (look.data.pieces.length && !confirm("Replace the look's current pieces with this breakdown? You can edit them afterwards."))
      return;
    const pieces: Piece[] = report.pieces.map((p) => ({
      piece: p.piece,
      productId: p.productIds[0] ?? "",
      match: p.match === "exact" ? "exact" : "similar",
      note: p.note,
    }));
    await ws.save("look", { ...look.data, pieces, approved: false }, look).catch(() => null);
    ws.go({ page: "look", id: look.id });
  }
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">
            {s.kind} session · {look ? "look: " + look.data.title : product ? "product: " + product.data.name : ""}
          </p>
          <h1>{s.topic.title}</h1>
          <p className="cts-muted">
            {s.status.replace("_", " ")} · {s.progress} · {dateTime(s.createdAt)}
            {s.result?.author ? " · by " + s.result.author : ""}
            {s.result?.execution ? ` · ${s.result.execution.model}` : ""}
          </p>
        </div>
        <div className="cts-actions">
          {s.status === "failed" && (
            <button className="cts-btn secondary" onClick={() => ws.mutate(`/sessions/${s.id}/retry`, {}).catch(() => null)}>
              <RotateCcw size={15} /> Retry
            </button>
          )}
          {report && look && (
            <button className="cts-btn primary" onClick={apply} disabled={ws.busy}>
              <Wand2 size={15} /> Apply pieces to look
            </button>
          )}
        </div>
      </div>
      {s.error && (
        <div role="alert" className="cts-banner error">
          {s.error}
        </div>
      )}
      {(s.status === "queued" || s.status === "in_progress") && (
        <section className="cts-card">
          <p>
            Working on it. Keep the runner going with <code>npm run runner:style</code>; this page updates by itself.
          </p>
        </section>
      )}
      {s.topic.question && (
        <section className="cts-card">
          <h2>Brief</h2>
          <p className="cts-pre">{s.topic.question}</p>
          {s.guidance && <p className="cts-muted">Guidance: {s.guidance}</p>}
        </section>
      )}
      {report && (
        <>
          <section className="cts-card">
            <h2>Summary</h2>
            <p className="cts-pre">{report.summary}</p>
          </section>
          <section className="cts-card">
            <h2>Pieces</h2>
            <div className="cts-table-wrap">
              <table className="cts-table">
                <thead>
                  <tr>
                    <th>Piece</th>
                    <th>Match</th>
                    <th>Products</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {report.pieces.map((p, i) => (
                    <tr key={i}>
                      <td>{p.piece}</td>
                      <td>
                        <Tag tone={p.match === "exact" ? "ok" : p.match === "similar" ? "sage" : "warn"}>{p.match}</Tag>
                      </td>
                      <td>
                        {p.productIds.map((pid) => (
                          <div key={pid}>
                            <Link to={{ page: "product", id: pid }} go={ws.go}>
                              {ws.product(pid)?.data.name ?? "Deleted product"}
                            </Link>
                          </div>
                        ))}
                      </td>
                      <td>{p.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {report.shoppingList.length > 0 && (
            <section className="cts-card">
              <h2>Still to find</h2>
              <p className="cts-muted">Search these on a marketplace, then add the product you pick to your catalogue.</p>
              <ul className="cts-plain">
                {report.shoppingList.map((x, i) => (
                  <li key={i}>
                    <strong>{x.piece}</strong> — <code>{x.searchQuery}</code> <span className="cts-muted">{x.why}</span>
                    <span className="cts-links">
                      {search(x.searchQuery).map(([label, url]) => (
                        <a key={label} href={url} target="_blank" rel="noopener noreferrer">
                          {label} <ExternalLink size={12} />
                        </a>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {report.warnings.length > 0 && (
            <section className="cts-card">
              <h2>Check before using</h2>
              <ul className="cts-warnings">
                {report.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {postIds.length > 0 && (
        <section className="cts-card">
          <h2>Drafts</h2>
          <ul className="cts-plain">
            {postIds.map((pid) => {
              const post = ws.state.posts.find((p) => p.id === pid);
              return post ? (
                <li key={pid} className="cts-row-inline">
                  <PlatformBadge platform={post.data.platform} />
                  <Link to={{ page: "post", id: pid }} go={ws.go}>
                    {post.data.segments[0].slice(0, 90)}
                    {post.data.segments[0].length > 90 ? "…" : ""}
                  </Link>
                  <StatusTag status={post.data.status} />
                </li>
              ) : (
                <li key={pid} className="cts-muted">
                  Deleted draft
                </li>
              );
            })}
          </ul>
          {s.result && "warnings" in s.result && s.result.warnings && s.result.warnings.length > 0 && (
            <ul className="cts-warnings">
              {s.result.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
