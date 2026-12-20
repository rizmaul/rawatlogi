import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, CalendarClock, Check } from "lucide-react";
import { apps, type AppEntry, type AppId } from "./apps";
import "./shell.css";

/** The part of Copy Their Style's /summary the picker reads. */
type Summary = {
  counts: { products: number; drafts: number; approved: number };
  upcoming: { title?: string; platform?: string; scheduledAt: string | null }[];
};
type Post = { id: string; data: { title?: string; platform?: string; status?: string; scheduledAt?: string | null } };
type Stats = {
  online: boolean;
  products: number;
  drafts: number;
  approved: number;
  upcoming: { app: AppEntry; title: string; platform: string; at: Date }[];
};

const tz = "Asia/Jakarta";
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
const whenFmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const getJson = async <T,>(url: string): Promise<T> => {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
};

/**
 * Reads one app's own API. Copy Their Style has a small /summary endpoint (counts and the next posts);
 * Rawatlogi still sends its whole /state. A failure only marks that app offline; the page still works.
 */
async function loadStats(app: AppEntry): Promise<Stats> {
  try {
    const from = new Date().toISOString();
    if (app.id === "copytheirstyle") {
      const summary = await getJson<Summary>(`/api/${app.id}/summary?from=${encodeURIComponent(from)}`);
      return {
        online: true,
        products: summary.counts.products,
        drafts: summary.counts.drafts,
        approved: summary.counts.approved,
        upcoming: summary.upcoming
          .filter((p) => p.scheduledAt)
          .map((p) => ({ app, title: p.title || "Untitled post", platform: p.platform ?? "", at: new Date(p.scheduledAt!) })),
      };
    }
    const state = await getJson<{ products?: unknown[]; posts?: Post[] }>(`/api/${app.id}/state`);
    const posts = state.posts ?? [];
    const now = Date.now();
    return {
      online: true,
      products: state.products?.length ?? 0,
      drafts: posts.filter((p) => p.data.status === "draft").length,
      approved: posts.filter((p) => p.data.status === "approved").length,
      upcoming: posts
        .filter((p) => p.data.status !== "published" && p.data.scheduledAt && Date.parse(p.data.scheduledAt) >= now)
        .map((p) => ({ app, title: p.data.title || "Untitled post", platform: p.data.platform ?? "", at: new Date(p.data.scheduledAt!) })),
    };
  } catch {
    return { online: false, products: 0, drafts: 0, approved: 0, upcoming: [] };
  }
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
}

function AppPicker({ notFound }: { notFound: boolean }) {
  const [stats, setStats] = useState<Partial<Record<AppId, Stats>>>({});

  useEffect(() => {
    if (notFound) return;
    let live = true;
    for (const app of apps) loadStats(app).then((s) => live && setStats((prev) => ({ ...prev, [app.id]: s })));
    return () => {
      live = false;
    };
  }, [notFound]);

  const upcoming = Object.values(stats)
    .flatMap((s) => s?.upcoming ?? [])
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, 5);
  const loaded = Object.keys(stats).length === apps.length;

  return (
    <main className="shell-picker">
      <div className="shell-picker-inner">
        <header className="shell-hero">
          <p className="shell-eyebrow">{notFound ? "404" : dayFmt.format(new Date()) + " · WIB"}</p>
          <h1>{notFound ? "That page doesn't exist." : `${greeting()}.`}</h1>
          <p className="shell-lede">
            {notFound
              ? "The address doesn't belong to any app. Pick one below."
              : "Your affiliate studios. Each app keeps its own products, posts, keys and data."}
          </p>
        </header>

        <ul className="shell-picker-grid">
          {apps.map((a) => {
            const s = stats[a.id];
            return (
              <li key={a.id}>
                <a className="shell-tile" href={a.basePath} style={{ "--app-color": a.color } as React.CSSProperties}>
                  <span className="shell-tile-top">
                    <span className="shell-tile-badge" aria-hidden>
                      {a.name.slice(0, 1)}
                    </span>
                    {s && (
                      <span className={"shell-online" + (s.online ? " on" : "")}>{s.online ? "Running" : "Offline"}</span>
                    )}
                  </span>
                  <strong className="shell-tile-name">{a.name}</strong>
                  <span className="shell-tile-tagline">{a.tagline}</span>
                  <ul className="shell-highlights">
                    {a.highlights.map((h) => (
                      <li key={h}>
                        <Check size={14} aria-hidden /> {h}
                      </li>
                    ))}
                  </ul>
                  <span className="shell-platforms" aria-label="Platforms">
                    {a.platforms.map((p) => (
                      <span key={p}>{p}</span>
                    ))}
                  </span>
                  {!notFound && (
                    <span className="shell-tile-stats">
                      <span>
                        <b>{s?.online ? s.products : "–"}</b> products
                      </span>
                      <span>
                        <b>{s?.online ? s.drafts : "–"}</b> drafts
                      </span>
                      <span>
                        <b>{s?.online ? s.approved : "–"}</b> approved
                      </span>
                    </span>
                  )}
                  <span className="shell-tile-open">
                    Open {a.name} <ArrowRight size={16} aria-hidden />
                  </span>
                </a>
              </li>
            );
          })}
        </ul>

        {!notFound && (
          <section className="shell-upnext" aria-labelledby="upnext">
            <h2 id="upnext">
              <CalendarClock size={18} aria-hidden /> Up next
            </h2>
            {!loaded ? (
              <p className="shell-muted">Loading the schedule…</p>
            ) : upcoming.length === 0 ? (
              <p className="shell-muted">Nothing scheduled yet. Schedule a post in either app and it shows here.</p>
            ) : (
              <ol>
                {upcoming.map((u, i) => (
                  <li key={i}>
                    <span className="shell-dot" style={{ background: u.app.color }} aria-hidden />
                    <time dateTime={u.at.toISOString()}>{whenFmt.format(u.at)}</time>
                    <span className="shell-upnext-title">{u.title}</span>
                    <span className="shell-upnext-meta">
                      {u.app.name}
                      {u.platform && ` · ${u.platform}`}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

export function mount(root: HTMLElement, notFound = false) {
  document.title = notFound ? "Page not found — Studio" : "Studio";
  document.body.style.margin = "0";
  createRoot(root).render(
    <React.StrictMode>
      <AppPicker notFound={notFound} />
    </React.StrictMode>,
  );
}
