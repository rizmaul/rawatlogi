// Response shapes of the dashboard's read endpoints (worker/copytheirstyle/views.ts).
// Table endpoints return one page of lean rows; detail endpoints return one record and what links to it.
import type { Aesthetic } from "./brand.ts";
import type { Brand, Look, Marketplace, Platform, Post, Product, RecordItem } from "./model.ts";
import type { StyleTags } from "./styleTags.ts";

export const DEFAULT_PAGE_SIZE = 15;
export const MAX_PAGE_SIZE = 50;

/** One page of a table. `all` counts every row of the kind, ignoring filters (for empty states). */
export type Page<T> = { items: T[]; total: number; page: number; pageSize: number; all: number };

export type ProductRow = {
  id: string;
  version: number;
  name: string;
  brandId: string;
  brandName: string;
  variant: string;
  category: string;
  colors: string;
  marketplace: Marketplace;
  price: number | null;
  confirmed: boolean;
  imageId: string | null;
  styleTags: Pick<StyleTags, "colorFamily" | "formality" | "aesthetics" | "flags"> | null;
  looks: number;
};
export type ProductTable = Page<ProductRow> & { hasTags: boolean };

export type BrandRow = {
  id: string;
  data: Brand;
  products: number;
  looks: number;
  minPrice: number | null;
  maxPrice: number | null;
};
export type BrandTable = Page<BrandRow> & { unbranded: number };

export type LookTileRow = {
  id: string;
  title: string;
  inspiration: string;
  aesthetic: Aesthetic | null;
  photo: string | null;
  pieces: number;
  linked: number;
  approved: boolean;
};

export type PostRow = {
  id: string;
  title: string;
  platform: Platform;
  status: Post["status"];
  scheduledAt: string | null;
  firstSegment: string;
  /** The look's title, else the first linked product's name; "" for a brand post. */
  subject: string;
};

export type CalendarPost = Pick<PostRow, "id" | "title" | "platform" | "status"> & { scheduledAt: string };

export type Summary = {
  counts: { products: number; looks: number; brands: number; posts: number; drafts: number; approved: number; scheduled: number };
  /** Unpublished scheduled posts, soonest first (at most 5); with ?from=, only those from that time. */
  upcoming: PostRow[];
  recentLooks: LookTileRow[];
};

export type ProductDetail = {
  product: RecordItem<Product>;
  looks: { id: string; title: string; inspiration: string; piece: string }[];
};
export type BrandDetail = {
  brand: RecordItem<Brand>;
  products: number;
  minPrice: number | null;
  maxPrice: number | null;
  looks: { id: string; title: string; inspiration: string; pieces: string[] }[];
};
export type LookDetail = {
  look: RecordItem<Look>;
  /** Products linked by the look's pieces. */
  products: RecordItem<Product>[];
  posts: Pick<PostRow, "id" | "title" | "platform" | "status" | "firstSegment">[];
};
export type PostDetail = {
  /** null for /details/posts/new. */
  post: RecordItem<Post> | null;
  look: RecordItem<Look> | null;
  products: RecordItem<Product>[];
};

export type ProductOption = { id: string; name: string; variant: string; brandName: string; imageId: string | null; price: number | null };
