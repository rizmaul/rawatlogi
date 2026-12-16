import { ExternalLink, Plus } from "lucide-react";
import { PageHead, Tag } from "../components/ui";
import { useState } from "react";
import { Pagination, SearchBar, usePaged } from "../components/Pager";
import { matchesQuery } from "../lib/catalog";
import type { Workspace } from "../hooks/useWorkspace";

export function ResearchPage({ workspace }: { workspace: Workspace }) {
  const { selected, state, setModal, results, searching, searched, getProduct } =
    workspace;
  const [query, setQuery] = useState("");
  const forProduct = state.evidence.filter(
    (e) => !selected || e.data.productId === selected,
  );
  const evidence = forProduct.filter((e) =>
    matchesQuery(query, [e.data.title, e.data.claim, e.data.limitations, e.data.authors, e.data.year, e.data.sourceId, e.data.studyType, e.data.verdict, getProduct(e.data.productId)?.data.name]),
  );
  const evidencePage = usePaged(evidence, 10, `${selected}|${query}`);
  const resultPage = usePaged(results, 10, results);
  return (
    <>
      <PageHead eyebrow="Research" title="Evidence library" lede="Sources from Europe PMC and PubMed, each saved with its claim, limitations and verdict, ready to cite.">
        <button
          className="primary"
          disabled={!state.products.length}
          onClick={() =>
            setModal({
              kind: "evidence",
              initial: { productId: selected || state.products[0]?.id },
            })
          }
        >
          <Plus size={16} /> Add source
        </button>
      </PageHead>
      {searched && (
        <>
          <div className="section-title">
            <h2>
              Publication results <span className="count">{results.length}</span>
            </h2>
          </div>
          {results.length ? (
            <div className="data-list">
              {resultPage.items.map((r) => (
                <div className="data-row" key={r.sourceId}>
                  <span className="grow">
                    <a
                      className="title"
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {r.title} <ExternalLink size={12} />
                    </a>
                    <span className="sub">{r.authors}</span>
                  </span>
                  <span className="meta">{r.year}</span>
                  {!r.abstract && <Tag tone="amber">Metadata only</Tag>}
                  <button
                    className="secondary sm"
                    disabled={!selected}
                    onClick={() =>
                      setModal({
                        kind: "evidence",
                        initial: { ...r, productId: selected, access: "abstract" },
                      })
                    }
                  >
                    Review & link
                  </button>
                </div>
              ))}
            </div>
          ) : (
            !searching && <p className="muted">No results.</p>
          )}
          <Pagination {...resultPage} label="Publication pages" />
        </>
      )}
      <div className="section-title">
        <h2>
          Saved evidence <span className="count">{query ? `${evidence.length} / ${forProduct.length}` : evidence.length}</span>
        </h2>
      </div>
      <div className="toolbar">
        <SearchBar value={query} onSearch={setQuery} label="Search evidence" placeholder="Title, claim, author, year or product" />
      </div>
      {evidence.length ? (
        <div className="data-list">
          {evidencePage.items.map((e) => (
            <button
              className="data-row"
              key={e.id}
              onClick={() => setModal({ kind: "evidence", record: e })}
            >
              <span className="grow">
                <span className="title">{e.data.title}</span>
                <span className="sub">{e.data.claim || "—"}</span>
              </span>
              {!selected && (
                <span className="meta hide-sm">
                  {getProduct(e.data.productId)?.data.name}
                </span>
              )}
              <span className="meta">
                {e.data.year}
                {e.data.access === "abstract" ? " · abstract" : " · full text"}
              </span>
              <Tag tone={e.data.verdict === "supported" ? "green" : "amber"}>{e.data.verdict}</Tag>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted">{query ? `No evidence matches “${query}”.` : "No saved evidence."}</p>
      )}
      <Pagination {...evidencePage} label="Evidence pages" />
    </>
  );
}
