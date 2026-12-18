// Product card: the product photo with its name, brand, price and short description below,
// drawn on a canvas in the browser (exact text, the app's own fonts) and stored as a product image.
import { normalizeProductImages, type Product, type ProductCard, type RecordItem } from "../../../shared/copytheirstyle/model";
import { api, imageUrl, rupiah, uploadImage } from "./lib";

/** 9:16, the same shape as generated look images, so both sit in one carousel. */
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;
/** Bump when the layout changes so every card counts as out of date and is redrawn. */
const LAYOUT_VERSION = 1;

const INK = "#1c1917";
const SOFT = "#57534e";
const PAPER = "#faf7f2";
const CLAY = "#b4532a";
const LINE = "#e7e0d6";
const SERIF = "Fraunces, Georgia, serif";
const SANS = "Inter, system-ui, sans-serif";

export type CardInput = { name: string; brand: string; price: number | null; shortDescription: string; imageId: string };

/**
 * The photo a card is drawn from: the one asked for, else the photo the current card was drawn from
 * (while it is still one of the product's photos), else the thumbnail.
 */
export function cardSourceImage(product: Product, sourceImageId?: string | null) {
  const photos = normalizeProductImages(product).images.map((img) => img.imageId);
  if (sourceImageId && photos.includes(sourceImageId)) return sourceImageId;
  const previous = product.card?.sourceImageId;
  if (previous && photos.includes(previous)) return previous;
  return product.imageId;
}

export function cardInput(product: Product, brand: string, sourceImageId?: string | null): CardInput | null {
  const imageId = cardSourceImage(product, sourceImageId);
  if (!imageId) return null;
  return {
    name: product.name.trim(),
    brand: brand.trim(),
    price: product.price,
    shortDescription: (product.shortDescription ?? "").trim(),
    imageId,
  };
}

/** Fingerprint of what the card shows (FNV-1a). */
export function cardKey(input: CardInput) {
  const text = JSON.stringify([LAYOUT_VERSION, input.name, input.brand, input.price, input.shortDescription, input.imageId]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `v${LAYOUT_VERSION}-${h.toString(16).padStart(8, "0")}`;
}

export type CardStatus = "no-photo" | "missing" | "stale" | "current";
export function cardStatus(product: Product, brand: string): CardStatus {
  const input = cardInput(product, brand);
  if (!input) return "no-photo";
  if (!product.card) return "missing";
  return product.card.key === cardKey(input) ? "current" : "stale";
}

async function loadImage(src: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  return img;
}

/** Split text into at most maxLines lines that fit width; the last line ends with … if cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const next = line ? line + " " + words[i] : words[i];
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = words[i];
    if (lines.length === maxLines) {
      line = "";
      break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  const used = lines.join(" ").split(/\s+/).filter(Boolean).length;
  if (used < words.length && lines.length) {
    let last = lines[lines.length - 1];
    while (last && ctx.measureText(last + "…").width > width) last = last.slice(0, -1).trimEnd();
    lines[lines.length - 1] = last + "…";
  }
  // A single word longer than the width: shorten it.
  return lines.map((l) => {
    let s = l;
    while (s.length > 1 && ctx.measureText(s).width > width) s = s.slice(0, -2) + "…";
    return s;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw the card and return it as an image file (PNG, or JPEG if the PNG is too large to upload). */
export async function renderProductCard(input: CardInput): Promise<File> {
  await Promise.all(
    [`600 68px ${SERIF}`, `600 36px ${SANS}`, `400 38px ${SANS}`, `700 60px ${SANS}`, `500 28px ${SANS}`].map((f) =>
      document.fonts.load(f).catch(() => []),
    ),
  );
  const photo = await loadImage(imageUrl(input.imageId));
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d")!;
  const M = 80; // side margin
  const textWidth = CARD_WIDTH - M * 2;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Photo panel: white, so photos with a cleared background and white-background photos both look intended.
  const panel = { x: M, y: 100, w: CARD_WIDTH - M * 2, h: 1160 };
  ctx.save();
  ctx.shadowColor = "rgba(28, 25, 23, 0.08)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 36);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
  const pad = 70;
  const scale = Math.min((panel.w - pad * 2) / photo.naturalWidth, (panel.h - pad * 2) / photo.naturalHeight);
  const pw = photo.naturalWidth * scale;
  const ph = photo.naturalHeight * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, panel.x + (panel.w - pw) / 2, panel.y + (panel.h - ph) / 2, pw, ph);

  // Text block.
  let y = panel.y + panel.h + 100;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (input.brand) {
    ctx.font = `600 36px ${SANS}`;
    ctx.fillStyle = CLAY;
    ctx.letterSpacing = "6px";
    ctx.fillText(wrap(ctx, input.brand.toUpperCase(), textWidth, 1)[0] ?? "", M, y);
    ctx.letterSpacing = "0px";
    y += 78;
  }
  ctx.font = `600 68px ${SERIF}`;
  ctx.fillStyle = INK;
  for (const line of wrap(ctx, input.name, textWidth, 2)) {
    ctx.fillText(line, M, y);
    y += 80;
  }
  if (input.shortDescription) {
    y += 6;
    ctx.font = `400 38px ${SANS}`;
    ctx.fillStyle = SOFT;
    for (const line of wrap(ctx, input.shortDescription, textWidth, 3)) {
      ctx.fillText(line, M, y);
      y += 54;
    }
  }

  // Footer: price on the left, app name on the right, above a thin rule.
  const footer = CARD_HEIGHT - 90;
  ctx.fillStyle = LINE;
  ctx.fillRect(M, footer - 90, textWidth, 2);
  if (input.price !== null) {
    ctx.font = `700 60px ${SANS}`;
    ctx.fillStyle = INK;
    ctx.fillText(rupiah(input.price).replace(/ /g, " "), M, footer);
  }
  ctx.font = `500 28px ${SANS}`;
  ctx.fillStyle = SOFT;
  ctx.textAlign = "right";
  ctx.fillText("copy their style", CARD_WIDTH - M, footer);

  const blob = (type: string, quality?: number) =>
    new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not draw the card."))), type, quality));
  let out = await blob("image/png");
  if (out.size > 4.5 * 1024 * 1024) out = await blob("image/jpeg", 0.92);
  return new File([out], "product-card." + (out.type === "image/png" ? "png" : "jpg"), { type: out.type });
}

/**
 * Draw and save a product's card. Saves through the normal product update with a version check,
 * so a product edited meanwhile is left alone (the next pass redraws it). Returns false if skipped.
 */
export async function saveProductCard(record: RecordItem<Product>, brand: string, sourceImageId?: string): Promise<boolean> {
  const input = cardInput(record.data, brand, sourceImageId);
  if (!input) throw new Error("Add a product photo first.");
  const file = await renderProductCard(input);
  const imageId = await uploadImage(file);
  const card: ProductCard = { imageId, key: cardKey(input), sourceImageId: input.imageId };
  try {
    await api(`/records/product/${encodeURIComponent(record.id)}`, { version: record.version, data: { ...record.data, card } }, "PUT");
    return true;
  } catch (e) {
    await api(`/images/${imageId}`, undefined, "DELETE").catch(() => {});
    if (/changed/i.test((e as Error).message)) return false;
    throw e;
  }
}
