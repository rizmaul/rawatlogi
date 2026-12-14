import { Download } from "lucide-react";
import { API_BASE } from "../lib";
import type { Workspace } from "../useWorkspace";
import { APISettings } from "../components/APISettings";
import { PromptSettings } from "../components/PromptSettings";

export function SettingsPage(_: { ws: Workspace }) {
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Copy Their Style only</p>
          <h1>Settings</h1>
        </div>
      </div>
      <p className="cts-muted">These settings, keys and prompts belong to Copy Their Style. Rawatlogi keeps its own.</p>
      <div className="cts-split">
        <APISettings />
        <section className="cts-card">
          <h2>Backup</h2>
          <p className="cts-muted">Products, looks, posts, sessions and jobs as JSON. Keys, settings and image files are not included.</p>
          <a className="cts-btn secondary" href={API_BASE + "/export"} target="_blank" rel="noopener noreferrer">
            <Download size={15} /> Export workspace JSON
          </a>
          <h2 className="cts-gap">Claude over MCP</h2>
          <p className="cts-muted">
            Claude Code connects to <code>/mcp/copytheirstyle</code> with its own token (<code>COPYTHEIRSTYLE_MCP_TOKEN</code> in <code>.dev.vars</code>). It can read the
            catalogue, break down looks and save drafts without an API key here.
          </p>
        </section>
      </div>
      <PromptSettings />
    </>
  );
}
