// Style tags for products: a fixed vocabulary that outfit rules and filters can compute over.
// Usually read by an AI from the product photo (source "ai-photo"); they are inference, not
// brand facts, and are never shown on product cards or in posts as claims.
import { z } from "zod";
import { aestheticKeys, type Aesthetic } from "./brand.ts";

export const styleRoles = {
  top: "Top",
  bottom: "Bottom",
  outer: "Outerwear",
  "one-piece": "One-piece",
  shoes: "Shoes",
  bag: "Bag",
  accessory: "Accessory",
} as const;
export const colorFamilies = {
  black: "Black",
  white: "White",
  neutral: "Neutral",
  earth: "Earth tone",
  denim: "Denim",
  pastel: "Pastel",
  bold: "Bold",
  print: "Print / multi",
} as const;
export const patterns = { solid: "Solid", stripe: "Stripe", check: "Check", floral: "Floral", graphic: "Graphic", other: "Other" } as const;
export const silhouettes = {
  fitted: "Fitted",
  regular: "Regular",
  relaxed: "Relaxed",
  oversized: "Oversized",
  cropped: "Cropped",
  "wide-leg": "Wide-leg",
  straight: "Straight",
  slim: "Slim",
} as const;
export const seasons = { warm: "Warm weather", cool: "Cool weather", all: "All year" } as const;
export const occasions = {
  office: "Office",
  campus: "Campus",
  weekend: "Weekend",
  date: "Date",
  party: "Party",
  travel: "Travel",
  sport: "Sport",
  "formal-event": "Formal event",
} as const;
export const formalityLabels = { 1: "Lounge", 2: "Casual", 3: "Smart casual", 4: "Office", 5: "Formal" } as const;
export const confidences = ["high", "medium", "low"] as const;

export type StyleRole = keyof typeof styleRoles;
export type ColorFamily = keyof typeof colorFamilies;
export type Occasion = keyof typeof occasions;

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const text = z.string().trim();

/** What a tagger returns for one product. */
export const tagValuesSchema = z.object({
  role: z.enum(keys(styleRoles)),
  colorFamily: z.enum(keys(colorFamilies)),
  primaryColor: text.min(1).max(40),
  pattern: z.enum(keys(patterns)),
  formality: z.number().int().min(1).max(5),
  aesthetics: z.array(z.enum(aestheticKeys as [Aesthetic, ...Aesthetic[]])).min(1).max(2),
  silhouette: z.enum(keys(silhouettes)),
  season: z.enum(keys(seasons)),
  occasions: z.array(z.enum(keys(occasions))).min(1).max(3),
  feel: text.min(1).max(300),
  confidence: z.enum(confidences),
});
export type TagValues = z.infer<typeof tagValuesSchema>;

/** The tags as stored on a product, with where they came from. */
export const styleTagsSchema = tagValuesSchema.extend({
  /** ai-photo = read by a model from the photo and store text; user = set or corrected by hand. */
  source: z.enum(["ai-photo", "user"]).default("ai-photo"),
  model: text.max(100).default(""),
  taggedAt: z.string().datetime().nullable().default(null),
  /** Points a person should check (role disagrees with the store's type, low confidence…). */
  flags: z.array(text.max(200)).max(10).default([]),
});
export type StyleTags = z.infer<typeof styleTagsSchema>;

/** Filter on style tags; every given field must match. An untagged product matches only an empty filter. */
export type StyleFilter = {
  role?: string;
  colorFamily?: string;
  aesthetic?: string;
  occasion?: string;
  season?: string;
  formalityMin?: number;
  formalityMax?: number;
  flagged?: boolean;
};
export function isEmptyStyleFilter(f: StyleFilter) {
  return Object.values(f).every((v) => v === undefined || v === "" || v === null);
}
export function matchesStyle(tags: StyleTags | null | undefined, f: StyleFilter) {
  if (isEmptyStyleFilter(f)) return true;
  if (!tags) return false;
  if (f.role && tags.role !== f.role) return false;
  if (f.colorFamily && tags.colorFamily !== f.colorFamily) return false;
  if (f.aesthetic && !(tags.aesthetics as string[]).includes(f.aesthetic)) return false;
  if (f.occasion && !(tags.occasions as string[]).includes(f.occasion)) return false;
  // "all year" pieces suit either season.
  if (f.season && tags.season !== f.season && tags.season !== "all") return false;
  if (f.formalityMin != null && tags.formality < f.formalityMin) return false;
  if (f.formalityMax != null && tags.formality > f.formalityMax) return false;
  if (f.flagged !== undefined && f.flagged !== tags.flags.length > 0) return false;
  return true;
}

/** Short one-line summary, e.g. "Top · Neutral (navy) · Casual 2/5 · casual, minimalist". */
export function styleSummary(t: StyleTags) {
  return [
    styleRoles[t.role],
    `${colorFamilies[t.colorFamily]} (${t.primaryColor})`,
    `${formalityLabels[t.formality as keyof typeof formalityLabels]} ${t.formality}/5`,
    t.aesthetics.join(", "),
  ].join(" · ");
}
