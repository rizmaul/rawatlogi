import { Plus } from "lucide-react";
import { useState } from "react";
import { platformLabels, platforms, type Post, type RecordItem } from "../../../../shared/copytheirstyle/model";
import { dateTime } from "../lib";
import type { Workspace } from "../useWorkspace";
import { matchesQuery, Pagination, SearchInput, usePaged } from "../components/Pager";
import { Empty, Link, PlatformBadge, StatusTag } from "../components/ui";
import { Selectable, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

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
  const [query, setQuery] = useState("");
  const posts = ws.state.posts.filter(
    (p) =>
      (!platform || p.data.platform === platform) &&
      (!status || p.data.status === status) &&
      matchesQuery(query, [p.data.title, ...p.data.segments, ws.look(p.data.lookId)?.data.title, ...p.data.productIds.map((id) => ws.product(id)?.data.name)]),
  );
  const paged = usePaged(posts, 15, `${platform}|${status}|${query}`);
  const selection = useSelection(ws.state.posts.map((p) => p.id));
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Writing</p>
          <h1>Posts</h1>
          <p className="cts-muted">Your LLM writes drafts over MCP (save_drafts); you review, approve and schedule them here.</p>
        </div>
        <div className="cts-actions">
          <Link className="cts-btn primary" to={{ page: "post", id: "new" }} go={ws.go}>
            <Plus size={15} /> Write a post
          </Link>
        </div>
      </div>
      <div className="cts-toolbar">
        <SearchInput value={query} onChange={setQuery} label="Search posts" placeholder="Title, text, look or product" />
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
        {ws.state.posts.length > 0 && <SelectToggle selection={selection} />}
      </div>
      <SelectionBar ws={ws} selection={selection} kind="post" shownIds={posts.map((p) => p.id)} />
      {posts.length ? (
        <>
          <div className="cts-list">
            {paged.items.map((p) => (
              <Selectable key={p.id} selection={selection} id={p.id} label={p.data.title}>
                <PostRow ws={ws} post={p} />
              </Selectable>
            ))}
          </div>
          <Pagination paged={paged} label="Post pages" />
        </>
      ) : (
        <section className="cts-card">
          <Empty title={ws.state.posts.length ? "No matching posts" : "No posts here"}>
            {ws.state.posts.length ? "Try another search, platform or status." : "Ask your LLM to write drafts about a look or a product, or write a post yourself."}
          </Empty>
        </section>
      )}
    </>
  );
}
