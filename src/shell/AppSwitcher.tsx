import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown, LayoutGrid } from "lucide-react";
import { apps, type AppId } from "./apps";
import "./shell.css";

/**
 * Compact menu for moving between hosted apps. Each app renders it in its own chrome.
 * Links are plain anchors: switching apps reloads the page so no code, styles or state carry over.
 */
export function AppSwitcher({ current, tone = "light" }: { current: AppId; tone?: "light" | "dark" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = apps.find((a) => a.id === current)!;
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className={"shell-switcher shell-" + tone} ref={ref}>
      <button
        type="button"
        className="shell-switcher-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Current app: ${active.name}. Switch app`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="shell-dot" style={{ background: active.color }} />
        <span className="shell-switcher-label">{active.name}</span>
        <ChevronsUpDown size={14} aria-hidden />
      </button>
      {open && (
        <div className="shell-menu" role="menu">
          <div className="shell-menu-title">Switch app</div>
          {apps.map((a) => (
            <a key={a.id} role="menuitem" className="shell-menu-item" href={a.basePath} aria-current={a.id === current || undefined}>
              <span className="shell-dot" style={{ background: a.color }} />
              <span className="shell-menu-text">
                <strong>{a.name}</strong>
                <small>{a.tagline}</small>
              </span>
              {a.id === current && <Check size={15} aria-hidden />}
            </a>
          ))}
          <a role="menuitem" className="shell-menu-item shell-menu-all" href="/">
            <LayoutGrid size={15} aria-hidden />
            <span>All apps</span>
          </a>
        </div>
      )}
    </div>
  );
}
