// Delete controls: a Delete button for detail pages, and Select mode for lists, where rows are
// ticked (across pages and filters) and deleted together through POST /api/delete.
import { CheckSquare, Trash2, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { DeleteKind, Workspace } from "../useWorkspace";

const nouns: Record<DeleteKind, [string, string]> = {
  brand: ["brand", "brands"],
  product: ["product", "products"],
  look: ["look", "looks"],
  post: ["post", "posts"],
};
export const count = (n: number, kind: DeleteKind) => `${n} ${nouns[kind][n === 1 ? 0 : 1]}`;

/** Delete button for a detail page header. Calls done() after a successful delete. */
export function DeleteButton({ ws, kind, id, name, done, disabled, title }: {
  ws: Workspace;
  kind: DeleteKind;
  id: string;
  name: string;
  done: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      className="cts-btn secondary danger"
      disabled={disabled || ws.busy}
      title={title}
      onClick={async () => {
        const result = await ws.bulkDelete([{ kind, id }], `Delete the ${kind} "${name}"? This cannot be undone.`).catch(() => null);
        if (result?.deleted.length) done();
      }}
    >
      <Trash2 size={15} /> Delete
    </button>
  );
}

/** Ticked rows of one list. Ticks survive paging and filtering; deleted rows drop out. */
export function useSelection(allIds: string[]) {
  const [on, setOn] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const key = allIds.join(",");
  useEffect(() => {
    const present = new Set(allIds);
    setPicked((s) => (Array.from(s).every((id) => present.has(id)) ? s : new Set(Array.from(s).filter((id) => present.has(id)))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return {
    on,
    picked,
    has: (id: string) => picked.has(id),
    toggle,
    set: (ids: string[]) => setPicked(new Set(ids)),
    start: () => setOn(true),
    stop: () => {
      setOn(false);
      setPicked(new Set());
    },
  };
}
export type Selection = ReturnType<typeof useSelection>;

/** "Select" toggle for a list toolbar. */
export function SelectToggle({ selection }: { selection: Selection }) {
  return selection.on ? null : (
    <button type="button" className="cts-btn secondary" onClick={selection.start}>
      <CheckSquare size={15} /> Select
    </button>
  );
}

/** The bar shown in Select mode: counts, select all shown, delete, done. */
export function SelectionBar({ ws, selection, kind, shownIds }: { ws: Workspace; selection: Selection; kind: DeleteKind; shownIds: string[] }) {
  if (!selection.on) return null;
  const n = selection.picked.size;
  const allShown = shownIds.length > 0 && shownIds.every(selection.has);
  return (
    <div className="cts-selection-bar" role="region" aria-label="Selection">
      <strong>{n ? `${count(n, kind)} selected` : `Tick the ${nouns[kind][1]} to delete`}</strong>
      <button type="button" className="cts-btn text" onClick={() => selection.set(allShown ? [] : shownIds)} disabled={!shownIds.length}>
        {allShown ? "Clear" : `Select all ${shownIds.length} shown`}
      </button>
      <span className="cts-spacer" />
      <button
        type="button"
        className="cts-btn primary danger-fill"
        disabled={!n || ws.busy}
        onClick={async () => {
          const result = await ws.bulkDelete(Array.from(selection.picked, (id) => ({ kind, id }))).catch(() => null);
          if (result && !result.refused.length) selection.stop();
        }}
      >
        <Trash2 size={15} /> Delete selected{n ? ` (${n})` : ""}
      </button>
      <button type="button" className="cts-btn secondary" onClick={selection.stop}>
        <X size={15} /> Done
      </button>
    </div>
  );
}

/** Wraps a list row or tile: in Select mode a tick box appears and clicking the row ticks it. */
export function Selectable({ selection, id, label, children, tile }: { selection: Selection; id: string; label: string; children: ReactNode; tile?: boolean }) {
  if (!selection.on) return <>{children}</>;
  const on = selection.has(id);
  return (
    <div
      className={(tile ? "cts-select-tile" : "cts-select-row") + (on ? " on" : "")}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("input")) return;
        e.preventDefault();
        e.stopPropagation();
        selection.toggle(id);
      }}
    >
      <input type="checkbox" className="cts-select-box" checked={on} onChange={() => selection.toggle(id)} aria-label={`Select ${label}`} />
      {children}
    </div>
  );
}
