import { Download } from "lucide-react";
import type { Workspace } from "../hooks/useWorkspace";
import { PageHead } from "../components/ui";
export function SettingsPage({ workspace }: { workspace: Workspace }) {
  return (
    <>
    <PageHead eyebrow="Rawatlogi only" title="Settings" lede="Rawatlogi keeps its own data; Copy Their Style has separate settings." />
    <div className="settings-grid">
      <section className="panel padded">
        <h2>Backup</h2>
        <button className="secondary space-top" onClick={workspace.download}>
          <Download size={16} />
          Export workspace JSON
        </button>
      </section>
    </div>
    </>
  );
}
