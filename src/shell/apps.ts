// Registry of the apps hosted on this site. Each app owns a URL prefix and is loaded on demand,
// so only the open app's code and styles are on the page. Switching apps is a full page load.
export type AppId = "rawatlogi" | "copytheirstyle";
export type AppEntry = {
  id: AppId;
  name: string;
  tagline: string;
  basePath: string;
  /** Brand color for the app's tile and switcher dot. */
  color: string;
  load: () => Promise<{ mount: (root: HTMLElement) => void }>;
};

export const apps: AppEntry[] = [
  {
    id: "rawatlogi",
    name: "Rawatlogi",
    tagline: "Evidence-based affiliate content studio for X and Threads",
    basePath: "/rawatlogi",
    color: "#43664a",
    load: () => import("../apps/rawatlogi/main"),
  },
  {
    id: "copytheirstyle",
    name: "Copy Their Style",
    tagline: "Fashion affiliate studio: looks to copy, marketplace products and posts for five platforms",
    basePath: "/copytheirstyle",
    color: "#b4532a",
    load: () => import("../apps/copytheirstyle/main"),
  },
];

/** Rawatlogi pages from before the multi-app split, which now live under /rawatlogi. */
const LEGACY_RAWATLOGI = ["/products", "/research", "/studio", "/calendar", "/settings"];

export type Resolved =
  | { kind: "picker" }
  | { kind: "app"; app: AppEntry }
  | { kind: "redirect"; to: string }
  | { kind: "notFound" };

export function resolvePath(pathname: string, search = ""): Resolved {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return { kind: "picker" };
  const app = apps.find((a) => path === a.basePath || path.startsWith(a.basePath + "/"));
  if (app) return { kind: "app", app };
  // Copy Their Style replaced the blank Starter app that lived at /starter.
  if (path === "/starter" || path.startsWith("/starter/")) return { kind: "redirect", to: "/copytheirstyle" };
  if (LEGACY_RAWATLOGI.some((p) => path === p || path.startsWith(p + "/")))
    return { kind: "redirect", to: "/rawatlogi" + path + search };
  return { kind: "notFound" };
}
