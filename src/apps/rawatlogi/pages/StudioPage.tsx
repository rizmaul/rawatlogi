import { Plus } from "lucide-react";
import { Pagination, usePaged } from "../components/Pager";
import type { Workspace } from "../hooks/useWorkspace";
import { PageHead } from "../components/ui";

export function StudioPage({ workspace }: { workspace: Workspace }) {
  const {
    selected,
    setSelected,
    state,
    newPost,
    postsFiltered,
    postCard,
  } = workspace;
  const posts = usePaged(postsFiltered, 10, selected);
  return (
    <>
      <PageHead eyebrow="Writing" title="Drafts & posts" lede="Claude writes drafts over MCP; you review, approve and schedule them here.">
        <button className="primary" disabled={!state.products.length} onClick={() => newPost()}>
          <Plus size={16} /> Write manually
        </button>
      </PageHead>
      <div className="section-title">
        <h2>
          Posts <span className="count">{postsFiltered.length}</span>
        </h2>
        {selected && (
          <button className="text-btn" onClick={() => setSelected("")}>
            Show all products
          </button>
        )}
      </div>
      {postsFiltered.length ? (
        <div className="data-list">{posts.items.map(postCard)}</div>
      ) : (
        <p className="muted">No drafts yet.</p>
      )}
      <Pagination {...posts} label="Post pages" />
    </>
  );
}
