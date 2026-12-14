import { useEffect, useState, type FormEvent } from "react";
import { Box, Check, Database, Pencil, Plus, Trash2, X } from "lucide-react";
import { AppSwitcher } from "../../shell/AppSwitcher";
import { starterApi, type Note } from "./api";

export function StarterApp({ notFound }: { notFound: boolean }) {
  useEffect(() => {
    document.title = notFound ? "Page not found — Starter" : "Starter";
  }, [notFound]);
  return (
    <div className="st-app">
      <header className="st-topbar">
        <a className="st-brand" href="/starter">
          <span className="st-brand-mark">
            <Box size={18} aria-hidden />
          </span>
          Starter
        </a>
        <span className="st-spacer" />
        <AppSwitcher current="starter" tone="dark" />
      </header>
      <main className="st-main">{notFound ? <NotFound /> : <Home />}</main>
    </div>
  );
}

function NotFound() {
  return (
    <section className="st-card st-empty">
      <h1>Page not found</h1>
      <p>Starter has a single page for now.</p>
      <a className="st-btn" href="/starter">
        Go to Starter home
      </a>
    </section>
  );
}

function Home() {
  const [health, setHealth] = useState<"checking" | "online" | "offline">("checking");
  useEffect(() => {
    starterApi.health().then(
      () => setHealth("online"),
      () => setHealth("offline"),
    );
  }, []);
  return (
    <>
      <section className="st-hero">
        <div>
          <p className="st-eyebrow">Blank app</p>
          <h1>Starter</h1>
          <p className="st-lede">
            A fresh app with its own database, storage, API and MCP endpoint. Nothing here is shared with Rawatlogi. Replace
            the notes example with your first feature.
          </p>
        </div>
        <span className={"st-status st-status-" + health}>
          <span className="st-status-dot" />
          {health === "checking" ? "Checking API" : health === "online" ? "API connected" : "API not reachable"}
        </span>
      </section>
      <div className="st-grid">
        <Notes />
        <aside className="st-card st-facts">
          <h2>
            <Database size={16} aria-hidden /> What this app owns
          </h2>
          <dl>
            <dt>Pages</dt>
            <dd>
              <code>/starter</code>
            </dd>
            <dt>API</dt>
            <dd>
              <code>/api/starter/*</code>
            </dd>
            <dt>Database</dt>
            <dd>
              <code>STARTER_DB</code> (D1)
            </dd>
            <dt>File storage</dt>
            <dd>
              <code>STARTER_BUCKET</code> (R2)
            </dd>
            <dt>MCP</dt>
            <dd>
              <code>/mcp/starter</code> with <code>STARTER_MCP_TOKEN</code>
            </dd>
          </dl>
        </aside>
      </div>
    </>
  );
}

function Notes() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; title: string; body: string } | null>(null);

  const load = () =>
    starterApi.listNotes().then(
      (n) => {
        setNotes(n);
        setError("");
      },
      (e: Error) => setError(e.message),
    );
  useEffect(() => {
    load();
  }, []);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await run(() => starterApi.createNote(title, body))) {
      setTitle("");
      setBody("");
    }
  }

  return (
    <section className="st-card">
      <h2>Notes</h2>
      <p className="st-muted">An example feature backed by Starter's own database.</p>
      <form className="st-form" onSubmit={add}>
        <input aria-label="Note title" placeholder="Title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <textarea aria-label="Note body" placeholder="Write something…" rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="st-btn" type="submit" disabled={busy || !title.trim()}>
          <Plus size={16} aria-hidden /> Add note
        </button>
      </form>
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      {notes === null ? (
        <p className="st-muted">Loading…</p>
      ) : notes.length === 0 ? (
        <p className="st-muted st-none">No notes yet.</p>
      ) : (
        <ul className="st-notes">
          {notes.map((n) =>
            editing?.id === n.id ? (
              <li key={n.id} className="st-note st-note-editing">
                <input aria-label="Edit title" value={editing.title} maxLength={200} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                <textarea aria-label="Edit body" rows={3} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
                <div className="st-row">
                  <button
                    className="st-btn"
                    disabled={busy || !editing.title.trim()}
                    onClick={async () => {
                      if (await run(() => starterApi.updateNote(n.id, editing.title, editing.body))) setEditing(null);
                    }}
                  >
                    <Check size={15} aria-hidden /> Save
                  </button>
                  <button className="st-btn st-btn-ghost" onClick={() => setEditing(null)}>
                    <X size={15} aria-hidden /> Cancel
                  </button>
                </div>
              </li>
            ) : (
              <li key={n.id} className="st-note">
                <div className="st-note-text">
                  <strong>{n.title}</strong>
                  {n.body && <p>{n.body}</p>}
                  <small>Updated {new Date(n.updatedAt).toLocaleString()}</small>
                </div>
                <div className="st-row">
                  <button className="st-icon" aria-label={`Edit ${n.title}`} onClick={() => setEditing({ id: n.id, title: n.title, body: n.body })}>
                    <Pencil size={15} />
                  </button>
                  <button
                    className="st-icon st-icon-danger"
                    aria-label={`Delete ${n.title}`}
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete "${n.title}"? This cannot be undone.`)) run(() => starterApi.deleteNote(n.id));
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}
