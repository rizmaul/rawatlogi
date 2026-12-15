import { Download } from "lucide-react";
import { API_BASE } from "../lib";
import type { Workspace } from "../useWorkspace";

export function SettingsPage(_: { ws: Workspace }) {
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Copy Their Style only</p>
          <h1>Settings</h1>
        </div>
      </div>
      <div className="cts-split">
        <section className="cts-card">
          <h2>Your LLM over MCP</h2>
          <p className="cts-muted">
            Copy Their Style has no AI of its own. Connect your LLM to <code>/mcp/copytheirstyle</code> with the bearer token{" "}
            <code>MCP_TOKEN</code> (the same token as Rawatlogi). It reads looks and products through the briefs (<code>get_styling_brief</code>,{" "}
            <code>get_writing_brief</code>, <code>get_image_brief</code>), then saves pieces with <code>update_look</code> and drafts with{" "}
            <code>save_drafts</code>. Every save is checked for exact affiliate links, disclosure and length.
          </p>
        </section>
        <section className="cts-card">
          <h2>Backup</h2>
          <p className="cts-muted">Products, looks and posts as JSON. Image files are not included.</p>
          <a className="cts-btn secondary" href={API_BASE + "/export"} target="_blank" rel="noopener noreferrer">
            <Download size={15} /> Export workspace JSON
          </a>
        </section>
      </div>
    </>
  );
}
