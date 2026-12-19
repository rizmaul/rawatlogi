// The caption of one platform: segments (X, Threads) or a single caption, segment images,
// and for Pinterest the pin title and pin link.
import { Copy, Plus, Trash2 } from "lucide-react";
import { limitFor, linksInText, platformLabels, singleSegment, weightedLength, type Platform } from "../../../../shared/copytheirstyle/model";
import { Field, ImagePicker, PlatformBadge } from "./ui";

export type Caption = { segments: string[]; segmentImages: (string | null)[]; headline: string; linkUrl: string };
export const blankCaption: Caption = { segments: [""], segmentImages: [], headline: "", linkUrl: "" };

export function CaptionEditor({
  platform,
  value,
  onChange,
  links,
  hashtags,
  copy,
  onBusy,
  heading,
}: {
  platform: Platform;
  value: Caption;
  onChange: (next: Caption) => void;
  /** The linked products, for the Pinterest pin link. */
  links: { name: string; url: string }[];
  hashtags: string;
  copy: (text: string) => void;
  onBusy: (busy: boolean) => void;
  /** Show the platform name above the editor (when several platforms are edited at once). */
  heading?: boolean;
}) {
  const single = singleSegment(platform);
  const set = (patch: Partial<Caption>) => onChange({ ...value, ...patch });
  const setSegment = (i: number, text: string) => set({ segments: value.segments.map((s, j) => (j === i ? text : s)) });
  const setImage = (i: number, id: string | null) => set({ segmentImages: value.segments.map((_, j) => (j === i ? id : (value.segmentImages[j] ?? null))) });
  const label = platformLabels[platform];
  return (
    <div className="cts-caption" data-platform={platform}>
      {heading && (
        <div className="cts-row-inline between cts-caption-head">
          <h3 className="cts-row-inline">
            <PlatformBadge platform={platform} /> {single ? "Caption" : "Thread"}
          </h3>
          <button type="button" className="cts-btn text" onClick={() => copy(value.segments.join("\n\n"))}>
            <Copy size={13} /> Copy {label} text
          </button>
        </div>
      )}
      {platform === "pinterest" && (
        <Field label="Pin title" hint={`${value.headline.length}/100`}>
          <input maxLength={100} value={value.headline} onChange={(e) => set({ headline: e.target.value })} aria-label={`${label} pin title`} />
        </Field>
      )}
      {value.segments.map((text, i) => {
        const length = weightedLength(text, platform);
        const over = length > limitFor(platform);
        const name = single ? "Caption" : `Segment ${i + 1}`;
        return (
          <div key={i} className="cts-segment">
            <div className="cts-row-inline between">
              <span className="cts-label">{name}</span>
              <span className={"cts-counter" + (over ? " over" : "")}>
                {length}/{limitFor(platform)}
              </span>
            </div>
            <textarea
              rows={single ? 8 : 5}
              value={text}
              onChange={(e) => setSegment(i, e.target.value)}
              aria-label={heading ? `${label} ${name.toLowerCase()}` : name}
            />
            <div className="cts-row-inline between">
              <ImagePicker label="Image" imageId={value.segmentImages[i] ?? null} onChange={(id) => setImage(i, id)} onBusy={onBusy} />
              <span className="cts-stack">
                <button type="button" className="cts-btn text" onClick={() => copy(text)}>
                  <Copy size={13} /> Copy
                </button>
                {!single && value.segments.length > 1 && (
                  <button
                    type="button"
                    className="cts-btn text danger"
                    onClick={() =>
                      set({ segments: value.segments.filter((_, j) => j !== i), segmentImages: value.segmentImages.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </span>
            </div>
          </div>
        );
      })}
      {!single && (
        <button type="button" className="cts-btn secondary" disabled={value.segments.length >= 12} onClick={() => set({ segments: [...value.segments, ""] })}>
          <Plus size={15} /> Add segment
        </button>
      )}
      {platform === "pinterest" && (
        <Field label="Pin link">
          <select value={value.linkUrl} onChange={(e) => set({ linkUrl: e.target.value })} aria-label="Pin link">
            <option value="">Not set</option>
            {links.map((l) => (
              <option key={l.url} value={l.url}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {platform !== "x" && hashtags && <p className="cts-muted cts-small">Suggested hashtags: {hashtags}</p>}
      {!linksInText(platform) && (
        <p className="cts-muted cts-small">
          Links in {label} text aren't clickable. {platform === "pinterest" ? "Set the pin link above." : "Use your TikTok Shop showcase or link in bio."}
        </p>
      )}
    </div>
  );
}
