import { Lightbulb, Play, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Topic } from "../../../../shared/copytheirstyle/sessions";
import type { Route } from "../lib";
import type { Workspace } from "../useWorkspace";
import { Field, Link } from "../components/ui";

type Draft = Topic & { on: boolean };
const blank: Draft = { title: "", question: "", searchQuery: "", rationale: "", on: true };

export function NewSessionPage({ ws, route }: { ws: Workspace; route: Extract<Route, { page: "newSession" }> }) {
  const [kind, setKind] = useState(route.kind);
  const [subject, setSubject] = useState(route.lookId ? "look:" + route.lookId : route.productId ? "product:" + route.productId : "");
  const [guidance, setGuidance] = useState("");
  const [topics, setTopics] = useState<Draft[]>([{ ...blank }]);
  const [jobId, setJobId] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const lookId = subject.startsWith("look:") ? subject.slice("look:".length) : "";
  const productId = subject.startsWith("product:") ? subject.slice("product:".length) : "";
  const job = ws.state.jobs.find((j) => j.id === jobId);
  // When the suggestion job finishes, offer its topics.
  useEffect(() => {
    if (job?.status === "completed" && job.result) {
      const result = JSON.parse(job.result);
      setTopics(result.topics.map((t: Topic) => ({ ...t, on: true })));
      setWarnings(result.warnings ?? []);
      setJobId("");
    } else if (job?.status === "failed") {
      ws.setError(job.error || "Topic suggestions failed.");
      setJobId("");
    }
  }, [job?.status]);
  const chosen = topics.filter((t) => t.on && t.title.trim().length >= 3);
  const subjectOk = kind === "styling" ? !!lookId : !!(lookId || productId);
  async function suggest() {
    const r = await ws.mutate<{ id: string }>("/topics/generate", { kind, lookId, productId, guidance }).catch(() => null);
    if (r) {
      setJobId(r.id);
      ws.setNotice("Topic suggestions queued. Keep the runner (npm run runner:style) running.");
    }
  }
  async function start() {
    const r = await ws
      .mutate<{ ids: string[] }>("/sessions", { kind, lookId, productId, guidance, topics: chosen.map(({ on, ...t }) => t) })
      .catch(() => null);
    if (r) {
      ws.setNotice(`${r.ids.length} session${r.ids.length > 1 ? "s" : ""} queued.`);
      ws.go(r.ids.length === 1 ? { page: "session", id: r.ids[0] } : { page: "studio" });
    }
  }
  const setTopic = (i: number, change: Partial<Draft>) => setTopics((ts) => ts.map((t, j) => (j === i ? { ...t, ...change } : t)));
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">AI session</p>
          <h1>{kind === "styling" ? "Find the pieces of a look" : "Write posts"}</h1>
        </div>
      </div>
      <div className="cts-split">
        <section className="cts-card">
          <div className="cts-segmented" role="radiogroup" aria-label="Session kind">
            {(["styling", "writing"] as const).map((k) => (
              <button key={k} role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
                {k === "styling" ? "Styling: match pieces to products" : "Writing: drafts for 5 platforms"}
              </button>
            ))}
          </div>
          <Field label={kind === "styling" ? "Look" : "Look or product"}>
            <select value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">Choose…</option>
              <optgroup label="Looks">
                {ws.state.looks.map((l) => (
                  <option key={l.id} value={"look:" + l.id}>
                    {l.data.title}
                  </option>
                ))}
              </optgroup>
              {kind === "writing" && (
                <optgroup label="Products">
                  {ws.state.products.map((p) => (
                    <option key={p.id} value={"product:" + p.id}>
                      {p.data.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </Field>
          <Field label="Guidance · optional" hint="Audience, budget, tone, what to focus on.">
            <textarea rows={3} value={guidance} onChange={(e) => setGuidance(e.target.value)} placeholder="e.g. Budget under 300 ribu, for college students" />
          </Field>
          <button className="cts-btn secondary" disabled={!subjectOk || !!jobId || ws.busy} onClick={suggest}>
            <Lightbulb size={15} /> {jobId ? "Waiting for suggestions…" : "Suggest topics with AI"}
          </button>
          <p className="cts-muted cts-small">
            Sessions run on your OpenAI-compatible key from{" "}
            <Link to={{ page: "settings" }} go={ws.go}>
              Settings
            </Link>{" "}
            through the local runner (<code>npm run runner:style</code>). Claude can do the same work over MCP without a key.
          </p>
        </section>
        <section className="cts-card">
          <h2>Topics</h2>
          {warnings.length > 0 && (
            <ul className="cts-warnings">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {topics.map((t, i) => (
            <div key={i} className="cts-topic">
              <label className="cts-check">
                <input type="checkbox" checked={t.on} onChange={(e) => setTopic(i, { on: e.target.checked })} aria-label="Use this topic" />
                <input className="cts-grow" value={t.title} onChange={(e) => setTopic(i, { title: e.target.value })} placeholder="Topic or angle" aria-label="Topic title" />
              </label>
              <textarea rows={2} value={t.question} onChange={(e) => setTopic(i, { question: e.target.value })} placeholder="Brief: what the session should produce" aria-label="Topic brief" />
              {t.rationale && <small className="cts-muted">{t.rationale}</small>}
              <button className="cts-btn text danger" onClick={() => setTopics((ts) => ts.filter((_, j) => j !== i))}>
                <Trash2 size={13} /> Remove
              </button>
            </div>
          ))}
          <div className="cts-actions">
            <button className="cts-btn secondary" disabled={topics.length >= 10} onClick={() => setTopics((ts) => [...ts, { ...blank }])}>
              <Plus size={15} /> Add topic
            </button>
            <button className="cts-btn primary" disabled={!subjectOk || !chosen.length || ws.busy} onClick={start}>
              <Play size={15} /> Start {chosen.length || ""} session{chosen.length === 1 ? "" : "s"}
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
