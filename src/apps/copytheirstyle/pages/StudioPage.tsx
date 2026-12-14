import { PenLine, Plus, Wand2 } from "lucide-react";
import { useState } from "react";
import { platformLabels, platforms, type Post, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { dateTime } from "../lib";
import type { Workspace } from "../useWorkspace";
import { Empty, Link, PlatformBadge, StatusTag, Tag } from "../components/ui";

export function PostRow({ ws, post: p }: { ws: Workspace; post: RecordItem<Post> }) {
  const subject = p.data.lookId ? ws.look(p.data.lookId)?.data.title : ws.product(p.data.productIds[0] ?? "")?.data.name;
  return (
    <Link to={{ page: "post", id: p.id }} go={ws.go} className="cts-row">
      <PlatformBadge platform={p.data.platform} />
      <span className="cts-grow">
        <span className="cts-row-title">{p.data.title}</span>
        <span className="cts-row-sub">{p.data.segments[0]}</span>
      </span>
      <span className="cts-row-meta cts-hide-sm">{subject ?? "Brand post"}</span>
      <span className="cts-row-meta">{p.data.scheduledAt ? dateTime(p.data.scheduledAt) : "Not scheduled"}</span>
      <StatusTag status={p.data.status} />
    </Link>
  );
}

export function StudioPage({ ws }: { ws: Workspace }) {
  const [platform, setPlatform] = useState("");
  const [status, setStatus] = useState("");
  const posts = ws.state.posts.filter((p) => (!platform || p.data.platform === platform) && (!status || p.data.status === status));
  const sessions = ws.state.sessions.slice(0, 12);
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Writing</p>
          <h1>Sessions & posts</h1>
        </div>
        <div className="cts-actions">
          <Link className="cts-btn secondary" to={{ page: "newSession", kind: "styling", lookId: "", productId: "" }} go={ws.go}>
            <Wand2 size={15} /> Styling session
          </Link>
          <Link className="cts-btn secondary" to={{ page: "post", id: "new" }} go={ws.go}>
            <Plus size={15} /> Blank post
          </Link>
          <Link className="cts-btn primary" to={{ page: "newSession", kind: "writing", lookId: "", productId: "" }} go={ws.go}>
            <PenLine size={15} /> Writing session
          </Link>
        </div>
      </div>
      <h2>Recent sessions</h2>
      {sessions.length ? (
        <div className="cts-list">
          {sessions.map((s) => (
            <Link key={s.id} to={{ page: "session", id: s.id }} go={ws.go} className="cts-row">
              <Tag tone={s.kind === "styling" ? "sage" : "clay"}>{s.kind}</Tag>
              <span className="cts-grow">
                <span className="cts-row-title">{s.topic.title}</span>
                <span className="cts-row-sub">{s.lookId ? ws.look(s.lookId)?.data.title : ws.product(s.productId ?? "")?.data.name}</span>
              </span>
              <span className="cts-row-meta">{s.progress}</span>
              <Tag tone={s.status === "failed" ? "warn" : s.status === "completed" ? "ok" : "plain"}>{s.status.replace("_", " ")}</Tag>
            </Link>
          ))}
        </div>
      ) : (
        <p className="cts-muted">No sessions yet.</p>
      )}
      <div className="cts-toolbar cts-gap">
        <h2>Posts</h2>
        <span className="cts-spacer" />
        <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="">All platforms</option>
          {platforms.map((p) => (
            <option key={p} value={p}>
              {platformLabels[p]}
            </option>
          ))}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          <option value="draft">Draft</option>
          <option value="approved">Approved</option>
          <option value="published">Published</option>
        </select>
      </div>
      {posts.length ? (
        <div className="cts-list">
          {posts.map((p) => (
            <PostRow key={p.id} ws={ws} post={p} />
          ))}
        </div>
      ) : (
        <section className="cts-card">
          <Empty title="No posts here">Start a writing session about a look or a product, or write a post yourself.</Empty>
        </section>
      )}
    </>
  );
}
