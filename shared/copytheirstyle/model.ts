import { z } from "zod";
import { aestheticKeys, matchLevelKeys, seriesKeys, type Aesthetic, type MatchLevel, type Series } from "./brand.ts";

// Generic helpers (record envelope, WIB dates, URL check) are shared with Rawatlogi; the data model is not.
export { httpUrl, jakartaInput, fromJakarta, jakartaDay, type RecordItem } from "../model.ts";
import { httpUrl } from "../model.ts";
import { styleTagsSchema } from "./styleTags.ts";

const aestheticEnum = z.enum(aestheticKeys as [Aesthetic, ...Aesthetic[]]);
const seriesEnum = z.enum(seriesKeys as [Series, ...Series[]]);
const matchEnum = z.enum(matchLevelKeys as [MatchLevel, ...MatchLevel[]]);
const text = z.string().trim();
const optionalUrl = z.union([httpUrl, z.literal("")]).default("");

export const categories = ["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Bags", "Accessories", "Other"] as const;
export const marketplaces = {
  "tiktok-shop": "TikTok Shop",
  shopee: "Shopee",
  tokopedia: "Tokopedia",
  lazada: "Lazada",
  other: "Other",
} as const;
export type Marketplace = keyof typeof marketplaces;
const marketplaceKeys = Object.keys(marketplaces) as [Marketplace, ...Marketplace[]];

export const platforms = ["x", "threads", "facebook", "pinterest", "tiktok"] as const;
export type Platform = (typeof platforms)[number];
export const platformLabels: Record<Platform, string> = {
  x: "X",
  threads: "Threads",
  facebook: "Facebook",
  pinterest: "Pinterest",
  tiktok: "TikTok",
};
/** Platforms whose post is a single caption rather than a thread of segments. */
export const singleSegment = (p: Platform) => p === "facebook" || p === "pinterest" || p === "tiktok";
/** Platforms where links in the text are not clickable: the link goes elsewhere (pin link, TikTok Shop showcase). */
export const linksInText = (p: Platform) => p === "x" || p === "threads" || p === "facebook";

// Brands live in their own table (brands); a product links one by brandId.
export const brandOrigins = { local: "Local (Indonesia)", international: "International" } as const;
export type BrandOrigin = keyof typeof brandOrigins;
export const priceTiers = { budget: "Budget", mid: "Mid-range", premium: "Premium", luxury: "Luxury" } as const;
export type PriceTier = keyof typeof priceTiers;
/** Social handle without the @ or a URL: letters, digits, dot and underscore. */
const handle = text
  .max(60)
  .transform((v) => v.replace(/^@+/, ""))
  .refine((v) => /^[A-Za-z0-9._]*$/.test(v), "Use the handle only, e.g. erigo.store (no URL)")
  .default("");
export const brandSchema = z.object({
  name: text.min(1).max(120),
  logoImageId: z.string().uuid().nullable().default(null),
  origin: z.enum(Object.keys(brandOrigins) as [BrandOrigin, ...BrandOrigin[]]).nullable().default(null),
  priceTier: z.enum(Object.keys(priceTiers) as [PriceTier, ...PriceTier[]]).nullable().default(null),
  website: optionalUrl,
  officialStore: optionalUrl,
  instagram: handle,
  tiktok: handle,
  description: text.max(2000).default(""),
  notes: text.max(6000).default(""),
});
export type Brand = z.infer<typeof brandSchema>;

export const SHORT_DESCRIPTION_MAX = 160;
export const productCardSchema = z.object({
  imageId: z.string().uuid(),
  /** Fingerprint of what the card shows; a different value means the card is out of date. */
  key: text.min(1).max(100),
  /** The product photo the card was drawn from; empty = the thumbnail at the time. */
  sourceImageId: z.string().uuid().nullable().default(null),
});

export const MAX_PRODUCT_IMAGES = 20;
export const productImageSchema = z.object({
  imageId: z.string().uuid(),
  /** upload = added by the user or the LLM; mockup = white-background version made with Gemini. */
  source: z.enum(["upload", "mockup"]).default("upload"),
});
export type ProductImage = z.infer<typeof productImageSchema>;
export type ProductCard = z.infer<typeof productCardSchema>;

export const productSchema = z.object({
  name: text.min(1).max(180),
  /** ID of a row in the brands table; empty = no brand recorded. */
  brandId: text.max(100).default(""),
  variant: text.max(180).default(""),
  category: z.enum(categories),
  marketplace: z.enum(marketplaceKeys).default("shopee"),
  affiliateUrl: httpUrl,
  listingUrl: optionalUrl,
  colors: text.max(500).default(""),
  sizes: text.max(500).default(""),
  material: text.max(1000).default(""),
  sellerClaims: text.max(6000).default(""),
  notes: text.max(6000).default(""),
  price: z.number().nonnegative().nullable().default(null),
  commission: z.number().min(0).max(100).nullable().default(null),
  confirmed: z.boolean().default(false),
  imageId: z.string().uuid().nullable().default(null),
  /** One or two sentences shown on the product card under the name. */
  shortDescription: text.max(SHORT_DESCRIPTION_MAX).default(""),
  /** The product card image (photo + name, brand, price, short description), drawn by the dashboard. */
  card: productCardSchema.nullable().default(null),
  /** Every photo of the product. imageId (the thumbnail) is always one of them. */
  images: z.array(productImageSchema).max(MAX_PRODUCT_IMAGES).default([]),
  /** Full product description from the listing or brand: read by the LLM over MCP, not printed on cards. */
  description: text.max(6000).default(""),
  /** Style tags for filtering and outfit building; usually AI output read from the photo. Null = not tagged. */
  styleTags: styleTagsSchema.nullable().default(null),
});

/**
 * A product's photos with the thumbnail first if it is missing from the list (products saved before
 * the list existed, or a thumbnail set over MCP), and a thumbnail when there is none but photos exist.
 */
export function normalizeProductImages<T extends { imageId: string | null; images?: ProductImage[] }>(p: T): T & { images: ProductImage[] } {
  let images = [...(p.images ?? [])].filter((img, i, all) => all.findIndex((x) => x.imageId === img.imageId) === i);
  if (p.imageId && !images.some((img) => img.imageId === p.imageId)) images = [{ imageId: p.imageId, source: "upload" }, ...images];
  return { ...p, images: images.slice(0, MAX_PRODUCT_IMAGES), imageId: p.imageId ?? images[0]?.imageId ?? null };
}

export const pieceSchema = z.object({
  piece: text.min(1).max(200),
  productId: text.max(100).default(""),
  match: matchEnum.default("similar"),
  note: text.max(1000).default(""),
});

export const MAX_GENERATED_IMAGES = 30;
export const generatedImageSchema = z.object({
  imageId: z.string().uuid(),
  productIds: z.array(text.min(1).max(100)).max(15).default([]),
  createdAt: z.string().datetime(),
});
export type GeneratedImage = z.infer<typeof generatedImageSchema>;

// A look is a style reference to copy: what someone wore, and which products recreate it.
export const lookSchema = z
  .object({
    title: text.min(1).max(250),
    inspiration: text.max(300).default(""),
    sourceUrl: optionalUrl,
    imageId: z.string().uuid().nullable().default(null),
    aesthetic: aestheticEnum.nullable().default(null),
    occasion: text.max(300).default(""),
    description: text.max(6000).default(""),
    pieces: z.array(pieceSchema).max(15).default([]),
    approved: z.boolean().default(false),
    // Images generated for this look from its products (Gemini). Added only by the server; the
    // form may remove them. Like the reference image, they are not used in posts automatically.
    generatedImages: z.array(generatedImageSchema).max(MAX_GENERATED_IMAGES).default([]),
  })
  .superRefine((v, ctx) => {
    v.pieces.forEach((p, i) => {
      if (p.match === "exact" && (!p.productId || !p.note))
        ctx.addIssue({
          code: "custom",
          path: ["pieces", i],
          message: "An exact match needs a linked product and a note saying how it was confirmed",
        });
    });
    if (v.approved && (!v.description || !v.pieces.some((p) => p.productId)))
      ctx.addIssue({
        code: "custom",
        message: "Approval needs a description and at least one piece linked to a product",
      });
  });

export const MAX_POST_IMAGES = 20;
/** Most look images a post made from a look starts with; product cards are added after them. */
export const MAX_LOOK_IMAGES_IN_POST = 5;
export const postSchema = z
  .object({
    // Empty lookId = a post about products alone. Empty productIds too = a brand post with no links.
    lookId: text.default(""),
    productIds: z.array(text.min(1)).max(10).default([]),
    title: text.min(1).max(250),
    platform: z.enum(platforms),
    segments: z.array(text.min(1).max(10000)).min(1).max(12),
    segmentImages: z.array(z.string().uuid().nullable()).max(12).default([]),
    // The post's own images in posting order (a carousel): look images, then product cards.
    images: z.array(z.string().uuid()).max(MAX_POST_IMAGES).default([]),
    // Pinterest pin title, at most 100 characters.
    headline: text.max(100).default(""),
    // Destination link for platforms whose text links are not clickable (the Pinterest pin link).
    linkUrl: optionalUrl,
    aesthetic: aestheticEnum.nullable().default(null),
    series: seriesEnum.nullable().default(null),
    status: z.enum(["draft", "approved", "published"]).default("draft"),
    scheduledAt: z.string().datetime().nullable().default(null),
    publishedUrl: optionalUrl,
    publishedAt: z.string().datetime().nullable().default(null),
    warnings: z.array(text.max(2000)).max(30).default([]),
  })
  .superRefine((v, ctx) => {
    if (singleSegment(v.platform) && v.segments.length > 1)
      ctx.addIssue({ code: "custom", message: `${platformLabels[v.platform]} posts have a single caption` });
    if (v.segmentImages.length > v.segments.length)
      ctx.addIssue({ code: "custom", message: "There are more segment images than segments" });
    if (new Set(v.images).size !== v.images.length) ctx.addIssue({ code: "custom", message: "An image is in the post twice" });
    if (new Set(v.productIds).size !== v.productIds.length)
      ctx.addIssue({ code: "custom", message: "A product is linked twice" });
    if (v.status === "draft") return;
    if (v.segments.some((s) => weightedLength(s, v.platform) > limitFor(v.platform)))
      ctx.addIssue({ code: "custom", message: "A segment exceeds the platform length limit" });
    if (v.productIds.length && !v.segments.some(hasDisclosure))
      ctx.addIssue({ code: "custom", message: "Include a clear affiliate disclosure before approval" });
    if (v.platform === "pinterest" && v.productIds.length && !v.linkUrl)
      ctx.addIssue({ code: "custom", message: "Set the pin link before approval" });
    if (v.platform === "pinterest" && !v.headline)
      ctx.addIssue({ code: "custom", message: "Add a pin title before approval" });
    if (v.status === "published" && !v.publishedUrl)
      ctx.addIssue({ code: "custom", message: "Record the published post URL" });
  });

export type Product = z.infer<typeof productSchema>;
export type Piece = z.infer<typeof pieceSchema>;
export type Look = z.infer<typeof lookSchema>;
export type Post = z.infer<typeof postSchema>;

// A URL runs to the next space, minus punctuation that ends the sentence around it
// ("…/f1, Celana …/f2." gives …/f1 and …/f2).
const URL_PATTERN = /https?:\/\/[^\s]*[^\s.,!?;:)\]}"'’”]/g;
const LIMITS: Record<Platform, number> = { x: 280, threads: 500, facebook: 2000, pinterest: 500, tiktok: 2200 };
export function limitFor(platform: Platform) {
  return LIMITS[platform];
}
// X: URLs count 23, characters above U+10FF count 2 (conservative). Others: Unicode code points.
export function weightedLength(value: string, platform: Platform) {
  if (platform !== "x") return Array.from(value).length;
  return Array.from(value.replace(URL_PATTERN, "a".repeat(23))).reduce(
    (sum, c) => sum + (c.codePointAt(0)! > 0x10ff ? 2 : 1),
    0,
  );
}
export function hasDisclosure(value: string) {
  return /\b(afiliasi|affiliate)\b/i.test(value);
}
export const urlsIn = (value: string) => value.match(URL_PATTERN) ?? [];

export const draftResultSchema = z
  .object({
    title: text.min(1).max(250),
    headline: text.min(1).max(100),
    pinterestLink: text.max(2000),
    x: z.array(text.min(1).max(10000)).min(1).max(12),
    threads: z.array(text.min(1).max(10000)).min(1).max(12),
    facebook: z.array(text.min(1).max(10000)).min(1).max(1),
    pinterest: z.array(text.min(1).max(10000)).min(1).max(1),
    tiktok: z.array(text.min(1).max(10000)).min(1).max(1),
    warnings: z.array(text.max(2000)).max(30),
    aesthetic: aestheticEnum.optional(),
    series: seriesEnum.optional(),
  })
  .strict();
export type DraftResult = z.infer<typeof draftResultSchema>;
