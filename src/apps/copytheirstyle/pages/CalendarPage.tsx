import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { jakartaDay, platformLabels } from "../../../../shared/copytheirstyle/model";
import type { CalendarPost } from "../../../../shared/copytheirstyle/views";
import { time } from "../lib";
import { useView } from "../useView";
import type { Workspace } from "../useWorkspace";
import { Link } from "../components/ui";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function CalendarPage({ ws }: { ws: Workspace }) {
  const today = jakartaDay(new Date().toISOString());
  const [month, setMonth] = useState(today.slice(0, 7)); // "YYYY-MM" in WIB
  const first = new Date(month + "-01T00:00:00Z");
  const offset = (first.getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => {
    const d = i - offset + 1;
    return d >= 1 && d <= days ? `${month}-${String(d).padStart(2, "0")}` : "";
  });
  // Only this month's scheduled posts, already in time order.
  const view = useView<{ month: string; posts: CalendarPost[] }>(ws, "/calendar?month=" + month);
  const byDay = new Map<string, CalendarPost[]>();
  for (const p of view.loading ? [] : (view.data?.posts ?? [])) {
    const day = jakartaDay(p.scheduledAt);
    byDay.set(day, [...(byDay.get(day) ?? []), p]);
  }
  const shift = (by: number) => {
    const d = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + by, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const label = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  return (
    <>
      <div className="cts-page-head">
        <div>
          <p className="cts-eyebrow">Posting plan · WIB</p>
          <h1>{label}</h1>
        </div>
        <div className="cts-actions">
          <button className="cts-icon-btn" aria-label="Previous month" onClick={() => shift(-1)}>
            <ChevronLeft size={18} />
          </button>
          <button className="cts-btn secondary" onClick={() => setMonth(today.slice(0, 7))}>
            Today
          </button>
          <button className="cts-icon-btn" aria-label="Next month" onClick={() => shift(1)}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="cts-calendar" role="grid" aria-label={label}>
        {WEEKDAYS.map((d) => (
          <div key={d} className="cts-cal-head" role="columnheader">
            {d}
          </div>
        ))}
        {cells.map((day, i) => (
          <div key={i} className={"cts-cal-cell" + (day ? "" : " blank") + (day === today ? " today" : "")} role="gridcell">
            {day && (
              <>
                <div className="cts-row-inline between">
                  <span className="cts-cal-date">{Number(day.slice(8))}</span>
                  <Link className="cts-cal-add" to={{ page: "post", id: "new", date: day }} go={ws.go} aria-label={`New post on ${day}`}>
                    <Plus size={13} />
                  </Link>
                </div>
                {(byDay.get(day) ?? []).map((p) => (
                  <Link key={p.id} to={{ page: "post", id: p.id }} go={ws.go} className={"cts-cal-post " + p.platform + " " + p.status}>
                    <span>{time(p.scheduledAt)}</span> {platformLabels[p.platform]} · {p.title}
                  </Link>
                ))}
              </>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
