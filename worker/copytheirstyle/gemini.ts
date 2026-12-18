// Gemini image generation (Nano Banana 3) for Copy Their Style looks.
// Uses the Gemini API Interactions endpoint with an API key kept in the GEMINI_API_KEY Worker secret.
// The key and the request body (which carries product photos) are never logged.
import { HTTPException } from "hono/http-exception";

export const DEFAULT_IMAGE_MODEL = "gemini-nano-banana-3";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";

export type InputImage = { mimeType: string; bytes: Uint8Array };
export type OutputImage = { mimeType: string; bytes: Uint8Array };
export type GeminiConfig = { apiKey?: string; model?: string };

export function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export function fromBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const IMAGE_MIME = /^image\/(png|jpeg|webp)$/;
/**
 * Collect every output image in a response. The docs show images as
 * steps[].content[] items of type "image" with `data` and `mime_type`; generateContent-style
 * `inlineData` parts are accepted too. Thought images (internal drafts) are skipped.
 */
export function imagesIn(response: unknown): OutputImage[] {
  const found: OutputImage[] = [];
  const seen = new Set<string>();
  const visit = (node: any) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(visit);
    if (node.thought === true || node.type === "thought") return;
    const inline = node.inlineData ?? node.inline_data;
    const data = inline?.data ?? (node.type === "image" ? node.data : undefined);
    const mime = inline?.mimeType ?? inline?.mime_type ?? node.mime_type ?? node.mimeType;
    if (typeof data === "string" && typeof mime === "string" && IMAGE_MIME.test(mime)) {
      if (!seen.has(data)) {
        seen.add(data);
        found.push({ mimeType: mime, bytes: fromBase64(data) });
      }
      return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== "input") visit(v);
  };
  visit(response);
  return found;
}

function errorText(body: any): string {
  const message = body?.error?.message ?? body?.errors?.[0]?.message ?? body?.message;
  return typeof message === "string" ? message.slice(0, 300) : "";
}

/** Send the prompt plus product photos; return the generated images (may be fewer than asked). */
export async function generateImages(
  config: GeminiConfig,
  prompt: string,
  images: InputImage[],
  output: { aspectRatio?: string; imageSize?: string } = {},
): Promise<OutputImage[]> {
  if (!config.apiKey)
    throw new HTTPException(503, { message: "Image generation is off. Set the GEMINI_API_KEY secret and restart the API." });
  const body = {
    model: config.model || DEFAULT_IMAGE_MODEL,
    input: [
      { type: "text", text: prompt },
      ...images.map((img) => ({ type: "image", mime_type: img.mimeType, data: toBase64(img.bytes) })),
    ],
    response_format: { type: "image", aspect_ratio: output.aspectRatio ?? "9:16", image_size: output.imageSize ?? "2K" },
  };
  let r: Response;
  try {
    r = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey, "Api-Revision": API_REVISION },
      body: JSON.stringify(body),
    });
  } catch {
    throw new HTTPException(502, { message: "Could not reach the Gemini API. Check the connection and try again." });
  }
  const result: any = await r.json().catch(() => null);
  if (!r.ok) {
    const detail = errorText(result);
    const status = r.status === 429 ? 429 : 502;
    throw new HTTPException(status, {
      message: `Gemini refused the request (HTTP ${r.status})${detail ? ": " + detail : "."}`,
    });
  }
  if (result?.status === "failed") throw new HTTPException(502, { message: "Gemini failed: " + (errorText(result) || "no reason given") });
  const out = imagesIn(result?.steps ?? result?.outputs ?? result?.candidates ?? result);
  if (!out.length)
    throw new HTTPException(502, {
      message: "Gemini returned no images. It may have blocked the request for safety; try other product photos.",
    });
  return out;
}
