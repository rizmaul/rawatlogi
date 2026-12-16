import { AlertCircle, CalendarDays, Check, LayoutGrid, Package, PenLine, RefreshCw, Settings2, Sparkles, Store, X } from "lucide-react";
import { AppSwitcher } from "../../shell/AppSwitcher";
import { Link } from "./components/ui";
import { ProductModal } from "./components/ProductModal";
import { ProductCardSync } from "./components/ProductCards";
import { BrandModal } from "./components/BrandModal";
import { BrandsPage, BrandPage } from "./pages/BrandsPage";
import { useWorkspace, type Workspace } from "./useWorkspace";
import type { Route } from "./lib";
import { OverviewPage } from "./pages/OverviewPage";
import { ProductsPage, ProductPage } from "./pages/ProductsPage";
import { LooksPage } from "./pages/LooksPage";
import { LookPage } from "./pages/LookPage";
import { StudioPage } from "./pages/StudioPage";
import { PostPage } from "./pages/PostPage";
import { CalendarPage } from "./pages/CalendarPage";
import { SettingsPage } from "./pages/SettingsPage";

const NAV = [
  ["overview", "Studio", LayoutGrid],
  ["looks", "Looks", Sparkles],
  ["products", "Products", Package],
  ["brands", "Brands", Store],
  ["studio", "Writing", PenLine],
  ["calendar", "Calendar", CalendarDays],
  ["settings", "Settings", Settings2],
] as const;
const SECTION: Partial<Record<Route["page"], (typeof NAV)[number][0]>> = {
  product: "products",
  brand: "brands",
  look: "looks",
  post: "studio",
};

function Page({ ws }: { ws: Workspace }) {
  const r = ws.route;
  switch (r.page) {
    case "overview":
      return <OverviewPage ws={ws} />;
    case "products":
      return <ProductsPage ws={ws} />;
    case "product":
      return <ProductPage ws={ws} id={r.id} />;
    case "brands":
      return <BrandsPage ws={ws} />;
    case "brand":
      return <BrandPage ws={ws} id={r.id} />;
    case "looks":
      return <LooksPage ws={ws} />;
    case "look":
      return <LookPage key={r.id} ws={ws} id={r.id} />;
    case "studio":
      return <StudioPage ws={ws} />;
    case "post":
      return <PostPage key={r.id} ws={ws} route={r} />;
    case "calendar":
      return <CalendarPage ws={ws} />;
    case "settings":
      return <SettingsPage ws={ws} />;
    default:
      return (
        <section className="cts-card cts-center">
          <h1>Page not found</h1>
          <p className="cts-muted">This Copy Their Style page doesn't exist.</p>
          <Link className="cts-btn primary" to={{ page: "overview" }} go={ws.go}>
            Back to the studio
          </Link>
        </section>
      );
  }
}

export function App() {
  const ws = useWorkspace();
  const section = SECTION[ws.route.page] ?? ws.route.page;
  const scheduled = ws.state.posts.filter((p) => p.data.scheduledAt && p.data.status !== "published").length;
  const navLinks = (className: string) =>
    NAV.map(([page, label, Icon]) => (
      <Link key={page} to={{ page } as Route} go={ws.go} className={className + (section === page ? " active" : "")} aria-current={section === page ? "page" : undefined}>
        <Icon size={18} aria-hidden />
        <span>{label}</span>
        {page === "calendar" && scheduled > 0 && <span className="cts-count">{scheduled}</span>}
      </Link>
    ));
  return (
    <div className="cts-app">
      <header className="cts-topbar">
        <Link to={{ page: "overview" }} go={ws.go} className="cts-wordmark" aria-label="Copy Their Style home">
          copy their <em>style</em>
        </Link>
        <nav className="cts-nav" aria-label="Main">
          {navLinks("cts-nav-link")}
        </nav>
        <span className="cts-spacer" />
        <span className={"cts-status " + (ws.online ? "on" : "")} title={ws.online ? "API connected" : "API not reachable"}>
          {ws.online ? "API connected" : "API offline"}
        </span>
        <button className="cts-icon-btn" aria-label="Refresh" title="Refresh" onClick={ws.refresh}>
          <RefreshCw size={16} />
        </button>
        <AppSwitcher current="copytheirstyle" />
      </header>
      <nav className="cts-tabbar" aria-label="Main (mobile)">
        {navLinks("cts-tab")}
      </nav>
      <main className="cts-main">
        {ws.error && (
          <div role="alert" className="cts-banner error">
            <AlertCircle size={18} aria-hidden />
            <span>{ws.error}</span>
            <button className="cts-icon-btn" aria-label="Dismiss" onClick={() => ws.setError("")}>
              <X size={15} />
            </button>
          </div>
        )}
        {ws.notice && (
          <div role="status" className="cts-toast">
            <Check size={16} aria-hidden /> {ws.notice}
          </div>
        )}
        {ws.loading ? <p className="cts-muted">Loading…</p> : <Page ws={ws} />}
      </main>
      <ProductCardSync ws={ws} />
      {ws.productModal && (
        <ProductModal ws={ws} record={ws.productModal.record} brandId={ws.productModal.brandId} close={() => ws.setProductModal(null)} />
      )}
      {ws.brandModal && <BrandModal ws={ws} record={ws.brandModal.record} close={() => ws.setBrandModal(null)} />}
    </div>
  );
}
