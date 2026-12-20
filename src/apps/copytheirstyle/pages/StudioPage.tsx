import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { platformLabels, platforms } from "../../../../shared/copytheirstyle/model";
import type { Page, PostRow as PostRowData } from "../../../../shared/copytheirstyle/views";
import { dateTime, qs } from "../lib";
import { useDebounced, useView } from "../useView";
import type { Workspace } from "../useWorkspace";
import { Pagination, SearchInput, useServerPaged } from "../components/Pager";
import { Empty, Link, PlatformBadge, StatusTag } from "../components/ui";
import { Selectable, SelectionBar, SelectToggle, useSelection } from "../components/Selection";

export function PostRow({ ws, post: p }: { ws: Workspace; post: PostRowData }) {
  return (
    <Link to={{ page: "post", id: p.id }} go={ws.go} className="cts-row">
      <PlatformBadge platform={p.platform} />
      <span className="cts-grow">
        <span className="cts-row-title">{p.title}</span>
        <span className="cts-row-sub">{p.firstSegment}</span>
      </span>
      <span className="cts-row-meta cts-hide-sm">{p.subject || "Brand post"}</span>
      <span className="cts-row-meta">{p.scheduledAt ? dateTime(p.scheduledAt) : "Not scheduled"}</span>
      <StatusTag status={p.status} />
    </Link>
  );
}

const PAGE_SIZE = 15;

export function StudioPage({ ws }: { ws: Workspace }) {
  const [platform, setPlatform] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [total, setTotal] = useState(0);
  const paged = useServerPaged(total, PAGE_SIZE, `${platform}|${status}|${q}`);
  const view = useView<Page<PostRowData>>(ws, "/tables/posts" + qs({ q, platform, status, page: paged.current, pageSize: PAGE_SIZE }));
  const table = view.data;
  useEffect(() => setTotal(table?.total ?? 0), [table?.total]);
  const posts = table?.items ?? [];
  const selection = useSelection();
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
        {!!table?.all && <SelectToggle selection={selection} />}
      </div>
      <SelectionBar ws={ws} selection={selection} kind="post" shownIds={posts.map((p) => p.id)} />
      {!table ? (
        <p className="cts-muted">{view.error ?? "Loading posts…"}</p>
      ) : posts.length ? (
        <>
          <div className="cts-list">
            {posts.map((p) => (
              <Selectable key={p.id} selection={selection} id={p.id} label={p.title}>
                <PostRow ws={ws} post={p} />
              </Selectable>
            ))}
          </div>
          <Pagination paged={paged} label="Post pages" />
        </>
      ) : (
        <section className="cts-card">
          <Empty title={table.all ? "No matching posts" : "No posts here"}>
            {table.all ? "Try another search, platform or status." : "Ask your LLM to write drafts about a look or a product, or write a post yourself."}
          </Empty>
        </section>
      )}
    </>
  );
}
