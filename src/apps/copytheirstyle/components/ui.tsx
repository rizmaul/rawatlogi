import { ImagePlus, Shirt, Sparkles, Trash2 } from "lucide-react";
import { useRef, useState, type AnchorHTMLAttributes, type ReactNode } from "react";
import { platformLabels, type Platform } from "../../../../shared/copytheirstyle/model";
import { href, imageUrl, uploadImage, type Route } from "../lib";

export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "clay" | "sage" | "ink" | "warn" | "ok" }) {
  return <span className={"cts-tag " + tone}>{children}</span>;
}
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="cts-empty">
      <Shirt size={28} aria-hidden />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="cts-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
/** In-app link that keeps open-in-new-tab and copy-link behaviour. */
export function Link({ to, go, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: Route; go: (r: Route) => void }) {
  return (
    <a
      {...props}
      href={href(to)}
      onClick={(e) => {
        props.onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go(to);
      }}
    />
  );
}
export function Thumb({ imageId, label, size = "md" }: { imageId: string | null; label: string; size?: "sm" | "md" | "lg" }) {
  return imageId ? (
    <img className={"cts-thumb " + size} src={imageUrl(imageId)} alt="" loading="lazy" />
  ) : (
    <span className={"cts-thumb " + size} aria-hidden>
      {label.slice(0, 1).toUpperCase()}
    </span>
  );
}
export function PlatformBadge({ platform }: { platform: Platform }) {
  return <span className={"cts-platform " + platform}>{platformLabels[platform]}</span>;
}
export function StatusTag({ status }: { status: string }) {
  return <Tag tone={status === "published" ? "ok" : status === "approved" ? "ink" : "plain"}>{status}</Tag>;
}
/** Upload (or remove) one image. Calls onBusy while uploading so the form can wait. */
export function ImagePicker({
  imageId,
  onChange,
  onBusy,
  label,
  hint,
}: {
  imageId: string | null;
  onChange: (id: string | null) => void;
  onBusy?: (busy: boolean) => void;
  label: string;
  hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) return setError("Choose an image smaller than 5 MB.");
    setUploading(true);
    onBusy?.(true);
    try {
      onChange(await uploadImage(file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      onBusy?.(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="cts-image-picker">
      <span className="cts-label">{label}</span>
      <div className="cts-image-row">
        {imageId ? <img src={imageUrl(imageId)} alt="" /> : <span className="cts-image-blank"><ImagePlus size={22} aria-hidden /></span>}
        <div className="cts-stack">
          <button type="button" className="cts-btn secondary" disabled={uploading} onClick={() => input.current?.click()}>
            <ImagePlus size={15} aria-hidden />
            {uploading ? "Uploading…" : imageId ? "Replace image" : "Upload image"}
          </button>
          {imageId && (
            <button type="button" className="cts-btn text danger" onClick={() => onChange(null)}>
              <Trash2 size={14} aria-hidden /> Remove
            </button>
          )}
          {hint && <small className="cts-muted">{hint}</small>}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {error && <p className="cts-error-text">{error}</p>}
    </div>
  );
}
export function useCopy(notify: (s: string) => void, fail: (s: string) => void) {
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied. Open the platform and post it yourself.");
    } catch {
      fail("Clipboard unavailable. Select and copy the text manually.");
    }
  };
}

/** Copies an instruction for the user's own LLM (connected to the copytheirstyle MCP). The app runs no AI. */
export function AskLLM({ text, label, notify, fail }: { text: string; label: string; notify: (s: string) => void; fail: (s: string) => void }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notify("Request copied. Paste it into your LLM (connected to the copytheirstyle MCP).");
    } catch {
      fail("Clipboard unavailable. Ask your LLM: " + text);
    }
  }
  return (
    <button type="button" className="cts-btn secondary" onClick={copy} title="Copies a request to paste into your own LLM">
      <Sparkles size={15} aria-hidden /> {label}
    </button>
  );
}
