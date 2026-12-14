import React from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, LayoutGrid } from "lucide-react";
import { apps } from "./apps";
import "./shell.css";

function AppPicker({ notFound }: { notFound: boolean }) {
  return (
    <main className="shell-picker">
      <header className="shell-picker-head">
        <span className="shell-picker-mark">
          <LayoutGrid size={20} aria-hidden />
        </span>
        <div>
          <h1>{notFound ? "Page not found" : "Apps"}</h1>
          <p>{notFound ? "That address doesn't belong to any app. Pick one below." : "Choose an app. Each one keeps its own data."}</p>
        </div>
      </header>
      <ul className="shell-picker-grid">
        {apps.map((a) => (
          <li key={a.id}>
            <a className="shell-tile" href={a.basePath} style={{ "--app-color": a.color } as React.CSSProperties}>
              <span className="shell-tile-badge">{a.name.slice(0, 1)}</span>
              <span className="shell-tile-text">
                <strong>{a.name}</strong>
                <small>{a.tagline}</small>
                <code>{a.basePath}</code>
              </span>
              <ArrowRight size={18} aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function mount(root: HTMLElement, notFound = false) {
  document.title = notFound ? "Page not found — Apps" : "Apps";
  document.body.style.margin = "0";
  createRoot(root).render(
    <React.StrictMode>
      <AppPicker notFound={notFound} />
    </React.StrictMode>,
  );
}
