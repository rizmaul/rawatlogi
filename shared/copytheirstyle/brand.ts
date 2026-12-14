// Copy Their Style vocabulary used by prompts, validation, the UI and MCP.
// Separate from Rawatlogi's brand.ts: nothing here is shared with Rawatlogi.
export const BRAND_NAME = "Copy Their Style";
export const BRAND_HASHTAG = "#copytheirstyle";

export const aesthetics = {
  casual: { label: "Casual", hashtag: "#outfitcasual" },
  streetwear: { label: "Streetwear", hashtag: "#streetwear" },
  korean: { label: "Korean style", hashtag: "#koreanstyle" },
  office: { label: "Office & smart casual", hashtag: "#outfitkantor" },
  modest: { label: "Modest", hashtag: "#modestfashion" },
  minimalist: { label: "Minimalist", hashtag: "#minimalistoutfit" },
  vintage: { label: "Vintage", hashtag: "#vintagestyle" },
  sporty: { label: "Sporty", hashtag: "#sportyoutfit" },
  formal: { label: "Party & formal", hashtag: "#outfitkondangan" },
} as const;

export const series = {
  "copy-the-look": { label: "Copy The Look", hashtag: "#copythelook", shape: "a look someone wore → the pieces that make it → where to get each piece" },
  "versi-hemat": { label: "Versi Hemat", hashtag: "#versihemat", shape: "an expensive or viral look → an affordable version, piece by piece" },
  "mix-and-match": { label: "Mix & Match", hashtag: "#mixandmatch", shape: "one item → two or three ways to wear it" },
  "outfit-buat": { label: "Outfit Buat…", hashtag: "#ideoutfit", shape: "an occasion (kantor, kondangan, ngedate, liburan) → a complete outfit" },
  "cek-ukuran": { label: "Cek Ukuran & Bahan", hashtag: "#cekukuran", shape: "a practical question about fit, size or fabric → how to choose" },
} as const;

// How close a catalogue product is to the piece in a look.
export const matchLevels = {
  exact: { label: "Exact item", note: "The same item the person wore, confirmed by a source (e.g. a brand tag)." },
  similar: { label: "Similar", note: "A product with the same idea: cut, colour or vibe." },
} as const;

export type Aesthetic = keyof typeof aesthetics;
export type Series = keyof typeof series;
export type MatchLevel = keyof typeof matchLevels;
export const aestheticKeys = Object.keys(aesthetics) as Aesthetic[];
export const seriesKeys = Object.keys(series) as Series[];
export const matchLevelKeys = Object.keys(matchLevels) as MatchLevel[];

/** Hashtags for platforms that use them (Threads, TikTok, Facebook, Pinterest). Never added to X text. */
export function brandHashtags(post: { aesthetic?: Aesthetic | null; series?: Series | null }) {
  return [BRAND_HASHTAG, post.series ? series[post.series].hashtag : "", post.aesthetic ? aesthetics[post.aesthetic].hashtag : ""].filter(Boolean);
}
