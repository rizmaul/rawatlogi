import { AlertCircle, Check, Leaf, RefreshCw, X } from "lucide-react";
import type { ReactNode } from "react";
import type { Workspace } from "../hooks/useWorkspace";
import type { Page } from "../types";
import { AppLink } from "./AppLink";
import { routeHref } from "../lib/routes";
import { AppSwitcher } from "../../../shell/AppSwitcher";

// Top bar with section links, plus a bottom tab bar on phones (same structure as Copy Their Style).
export function WorkspaceLayout({
  workspace,
  children,
}: {
  workspace: Workspace;
  children: ReactNode;
}) {
  const { page, error, setError, notice, loading, online, refresh, navigate, scheduled, nav, selected } = workspace;
  const section = (key: Page) =>
    page === key || (key === "studio" && page.startsWith("post"));
  const links = (className: string) =>
    nav.map(([key, label, Icon]) => (
      <AppLink
        key={key}
        href={routeHref(key, key === "products" || key === "settings" ? "" : selected)}
        className={className + (section(key) ? " active" : "")}
        aria-current={section(key) ? "page" : undefined}
        onNavigate={() => navigate(key)}
      >
        <Icon size={18} aria-hidden />
        <span>{label}</span>
        {key === "calendar" && scheduled > 0 && <span className="rl-count">{scheduled}</span>}
      </AppLink>
    ));
  return (
    <div className="rl-app">
      <header className="rl-topbar">
        <AppLink
          href={routeHref("overview")}
          className="rl-wordmark"
          aria-label="Rawatlogi home"
          onNavigate={() => navigate("overview")}
        >
          <span className="rl-wordmark-icon">
            <Leaf size={18} aria-hidden />
          </span>
          rawatlogi<span className="rl-wordmark-dot">.</span>
        </AppLink>
        <nav className="rl-nav" aria-label="Main">
          {links("rl-nav-link")}
        </nav>
        <span className="rl-spacer" />
        <span className={"rl-status " + (online ? "on" : "")} title={online ? "API connected" : "API not reachable"}>
          {online ? "API connected" : "API offline"}
        </span>
        <button className="icon-btn" aria-label="Refresh workspace" title="Refresh" onClick={refresh}>
          <RefreshCw size={16} />
        </button>
        <AppSwitcher current="rawatlogi" />
      </header>
      <nav className="rl-tabbar" aria-label="Main (mobile)">
        {links("rl-tab")}
      </nav>
      <main className="rl-main">
        {error && (
          <div role="alert" className="banner error">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button className="icon-btn" aria-label="Dismiss" onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="toast">
            <Check size={17} />
            {notice}
          </div>
        )}
        {loading ? <p className="muted">Loading…</p> : children}
      </main>
    </div>
  );
}
