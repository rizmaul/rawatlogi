#!/usr/bin/env node
// Scrape fashion product catalogues (name, price, images, link) from the
// Indonesian sites of a few stores, for building post ideas.
//
//   node scripts/scrape-catalog.mjs                    # every brand, 10 per clothing type
//   node scripts/scrape-catalog.mjs zara erigo --per-type 5 --images
//
// Products are taken per clothing type (t-shirts, jeans, dresses, shoes…; see
// TYPES) and, for stores with women's and men's menus, per gender, so every
// type a store sells is covered evenly. Each store's menu is matched to the
// types by name; sale pages are used only for types the main menu lacks.
//
// Output: data/catalog/<brand>.json, data/catalog/all.json,
// data/catalog/coverage.json (which types each brand has, and lacks) and, with
// --images, data/catalog/images/<brand>/. It reads robots.txt and skips paths it
// disallows, waits between requests, and stops on a brand that refuses access
// (403) instead of retrying. Uniqlo is left out: it refuses non-browser requests.
//
// Each product also keeps what the store publishes about it: description,
// material, care, sizes and a fit the store names (see storeFacts). Zara needs
// one product-page request per product for these; --no-details skips that.
//
// Product photos belong to the brands. Use them as reference, not as reposts.

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export const BRANDS = {
  zara: { name: 'Zara', kind: 'zara', origin: 'https://www.zara.com', locale: '/id/en' },
  pullandbear: {
    name: 'Pull&Bear',
    kind: 'inditex',
    origin: 'https://www.pullandbear.com',
    locale: '/id/en',
    storeId: 25009551,
    catalogId: 20309459,
  },
  bershka: { name: 'Bershka', kind: 'inditex', origin: 'https://www.bershka.com', locale: '/id/en', storeId: 45109551 },
  stradivarius: {
    name: 'Stradivarius',
    kind: 'inditex',
    origin: 'https://www.stradivarius.com',
    locale: '/id/en',
    storeId: 55009601,
    catalogId: 50331098,
  },
  massimodutti: {
    name: 'Massimo Dutti',
    kind: 'inditex',
    origin: 'https://www.massimodutti.com',
    locale: '/id/en',
    storeId: 35009500,
  },
  erigo: { name: 'Erigo', kind: 'shopify', origin: 'https://erigostore.co.id' },
  cottonink: { name: 'Cottonink', kind: 'shopify', origin: 'https://cottonink.co.id' },
  thisisapril: { name: 'This Is April', kind: 'shopify', origin: 'https://www.thisisapril.com' },
  buttonscarves: { name: 'Buttonscarves', kind: 'shopify', origin: 'https://www.buttonscarves.com' },
  thenblank: { name: 'Thenblank', kind: 'shopify', origin: 'https://thenblank.com' },
};

// ---------- clothing types ----------

// Order matters: a name is given the first type it matches, so the narrower
// patterns (t-shirts, sweatshirts) come before the ones they overlap (shirts).
export const TYPES = [
  { key: 't-shirts', label: 'T-shirts & polos', re: /\bT-?SHIRTS?\b|\bTEES?\b|\bPOLOS?\b|\bKAOS\b/ },
  { key: 'sweatshirts', label: 'Sweatshirts & hoodies', re: /SWEATSHIRT|HOODIE|CREWNECK/ },
  { key: 'shirts', label: 'Shirts & blouses', re: /(?<!T-|T |POLO |COTTON )\bSHIRTS?\b|OVERSHIRT|BLOUSE|\bKEMEJA\b/ },
  { key: 'tops', label: 'Tops & bodysuits', re: /\bTOPS?\b|BODYSUIT|\bBODIES\b|CAMISOLE|\bTANK|\bATASAN\b|\bTUNIK|\bTUNIC/ },
  { key: 'knitwear', label: 'Knitwear', re: /KNIT|SWEATER|JUMPER|CARDIGAN|\bRAJUT\b/ },
  { key: 'jackets', label: 'Jackets & coats', re: /JACKET|\bCOATS?\b|BLAZER|PUFFER|TRENCH|PARKA|OUTERWEAR|GILET|BOMBER|\bJAKET\b|OUTER\b/ },
  { key: 'jeans', label: 'Jeans', re: /\bJEANS?\b|\bDENIM\b/ },
  { key: 'trousers', label: 'Trousers', re: /TROUSER|\bPANTS?\b|CHINO|JOGGER|\bCARGO\b|\bCELANA\b|CULOTTE/ },
  { key: 'shorts', label: 'Shorts', re: /\bSHORTS\b|BERMUDA|\bJORTS\b|\bCAPRIS?\b/ },
  { key: 'skirts', label: 'Skirts', re: /SKIRT|\bROK\b/ },
  { key: 'dresses', label: 'Dresses & jumpsuits', re: /DRESS|JUMPSUIT|\bGAMIS\b|\bABAYA\b|\bKAFTAN\b/ },
  { key: 'suits', label: 'Suits', re: /\bSUITS?\b/ },
  { key: 'shoes', label: 'Shoes', re: /SHOE|TRAINER|SNEAKER|\bBOOTS?\b|SANDAL|\bHEELS?\b|LOAFER|BALLET|\bFLATS\b|\bSEPATU\b/ },
  { key: 'bags', label: 'Bags', re: /\bBAGS?\b|BACKPACK|HANDBAG|\bTAS\b|\bPURSES?\b/ },
  {
    key: 'accessories',
    label: 'Accessories',
    re: /ACCESSOR|JEWEL|\bBELTS?\b|\bHATS?\b|SCARF|SCARVES|SUNGLASS|\bCAPS?\b|BEANIE|HIJAB|SHAWL|PASHMINA|KERUDUNG|\bKHIMAR\b|BANDANA/,
  },
];
const TYPE_BY_KEY = new Map(TYPES.map((t) => [t.key, t]));

/** Every clothing type a name (a menu entry, a product type or title) points to, in TYPES order. */
export function typesOf(name) {
  const upper = String(name || '').toUpperCase();
  return TYPES.filter((t) => t.re.test(upper)).map((t) => t.key);
}

// Menu entries that are not regular clothing pages: never used.
const SKIP_MENU =
  /\{\{|HIDDEN|PARTY|TEEN|COLLAB|\bX\b|EDITION|LIMITED|GIFT|PERFUME|FRAGRANCE|BEAUTY|LINGERIE|UNDERWEAR|SWIM|TRAVEL|ATHLETIC|SPECIAL|SHOP BY SIZE|ART IN PROGRESS|PACIFIC REPUBLIC|STWD|CONCERT|FIFA|ESPACIO|OUT OF CORE|DIVIDER|LOOKBOOK|CAMPAIGN|EDITORIAL|STORE/;
// Sale pages: used only for types the rest of the menu lacks.
const SALE_MENU = /\bSALE\b|% OFF/;
const SEE_ALL = /^(SEE|VIEW|SHOP)?\s*ALL$/;

const viewId = (node) => node.viewCategoryId ?? node.redirectCategoryId ?? null;

/** Category ids that may hold a menu entry's products, best first: its own "see all" page, then its sub-pages. */
export function candidateIds(node) {
  const ids = [];
  const add = (id) => {
    if (id != null && !ids.includes(id)) ids.push(id);
  };
  const subs = (node.subcategories || []).filter((s) => !SKIP_MENU.test(String(s.name || '').toUpperCase()));
  add(viewId(node));
  for (const s of subs) if (SEE_ALL.test(String(s.name || '').trim().toUpperCase())) add(viewId(s) ?? s.id);
  add(node.id);
  for (const s of subs) if (!SEE_ALL.test(String(s.name || '').trim().toUpperCase())) candidateIds(s).forEach(add);
  return ids;
}

/**
 * For one gender's menu (WOMAN, MAN…), the best menu entry for each clothing type:
 * the shallowest entry that names it, first in menu order on a tie. An entry that
 * names two types ("SWEATSHIRTS | JOGGERS") counts for the first, but loses to a
 * plainer entry up to one level deeper. Sale pages fill only the types left over.
 */
export function pickTypeCategories(root) {
  const pick = (inSale) => {
    const best = new Map();
    // parentTypes: the type of the nearest single-type entry above. A sub-page of such
    // an entry is a style filter of it ("COATS / SHORTS" means short coats), so it may
    // only stand for that type. A two-type entry ("SHOES | BAGS") is a section heading
    // and does not restrict what sits under it.
    const walk = (node, depth, trail, underSale, parentTypes) => {
      for (const child of node.subcategories || []) {
        const name = String(child.name || '').trim();
        const upper = name.toUpperCase();
        if (!name) {
          walk(child, depth + 1, trail, underSale, parentTypes); // unnamed grouping node
          continue;
        }
        if (SKIP_MENU.test(upper)) continue;
        const sale = underSale || SALE_MENU.test(upper);
        const path = [...trail, name];
        let types = typesOf(name);
        if (parentTypes) types = types.filter((t) => parentTypes.includes(t));
        if (types.length && sale === inSale) {
          const score = depth + (types.length > 1 ? 1.5 : 0);
          const cur = best.get(types[0]);
          if (!cur || score < cur.score) best.set(types[0], { score, node: child, path });
        }
        walk(child, depth + 1, path, sale, types.length === 1 ? types : parentTypes);
      }
    };
    walk(root, 1, [root.name], false, null);
    return best;
  };
  const main = pick(false);
  for (const [type, entry] of pick(true)) if (!main.has(type)) main.set(type, entry);
  return TYPES.filter((t) => main.has(t.key)).map((t) => {
    const { node, path } = main.get(t.key);
    return { type: t.key, path: path.join(' / '), ids: candidateIds(node) };
  });
}

function genderOf(name) {
  if (/^(WOMAN|WOMEN)$/i.test(name)) return 'women';
  if (/^(MAN|MEN)$/i.test(name)) return 'men';
  return null;
}

function tagProduct(item, type, gender) {
  item.type = type;
  item.typeLabel = TYPE_BY_KEY.get(type)?.label ?? type;
  item.gender = gender;
  return item;
}

// ---------- helpers ----------

/** Inditex sends prices in hundredths: "64990000" is Rp649.900. */
export function inditexPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n / 100 : null;
}

function shopifyPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const IMAGE_URL = /^https?:\/\/[^\s"']+\.(?:jpe?g|png|webp)(?:\?[^\s"']*)?$/i;

/** Every image URL found anywhere inside a JSON value, in order, without duplicates. */
export function harvestImageUrls(value, out = new Set()) {
  if (typeof value === 'string') {
    const url = value.replace('{width}', '1024');
    if (IMAGE_URL.test(url)) out.add(url);
  } else if (Array.isArray(value)) {
    for (const v of value) harvestImageUrls(v, out);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) harvestImageUrls(v, out);
  }
  return [...out];
}

/** Robots.txt rules for user-agent *: longest matching rule wins, Allow wins ties. */
export function parseRobots(text) {
  const rules = [];
  let applies = false;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      applies = lastWasAgent ? applies || val === '*' : val === '*';
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies || (key !== 'allow' && key !== 'disallow') || !val) continue;
    const pattern = val.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$');
    rules.push({ allow: key === 'allow', length: val.length, re: new RegExp('^' + pattern) });
  }
  return (pathAndQuery) => {
    let best = null;
    for (const r of rules) {
      if (!r.re.test(pathAndQuery)) continue;
      if (!best || r.length > best.length || (r.length === best.length && r.allow)) best = r;
    }
    return best ? best.allow : true;
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Client {
  constructor(origin, delayMs) {
    this.origin = origin;
    this.delayMs = delayMs;
    this.allowed = null;
    this.last = 0;
  }

  async robots() {
    if (this.allowed) return this.allowed;
    try {
      const res = await fetch(this.origin + '/robots.txt', {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(20000),
      });
      this.allowed = res.ok ? parseRobots(await res.text()) : () => true;
    } catch {
      this.allowed = () => true;
    }
    return this.allowed;
  }

  async get(url, { json = true } = {}) {
    const u = new URL(url, this.origin);
    const allowed = await this.robots();
    if (u.origin === this.origin && !allowed(u.pathname + u.search)) {
      throw new Error(`robots.txt disallows ${u.pathname}`);
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const wait = this.last + this.delayMs - Date.now();
      if (wait > 0) await sleep(wait);
      this.last = Date.now();
      const res = await fetch(u, {
        headers: { 'user-agent': USER_AGENT, accept: json ? 'application/json' : '*/*' },
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 403) throw new Error(`refused access (403) to ${u.pathname}`);
      if (res.status === 429 || res.status >= 500) {
        const after = Number(res.headers.get('retry-after'));
        const waitS = Math.min(Number.isFinite(after) && after > 0 ? after : 5 * 2 ** attempt, 60);
        console.log(`  HTTP ${res.status}, waiting ${waitS}s before retrying ${u.pathname}`);
        await sleep(waitS * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${u.pathname}`);
      if (json) return res.json();
      const type = res.headers.get('content-type') || '';
      if (!type.startsWith('image/')) throw new Error(`not an image (${type || 'unknown type'}) at ${u.pathname}`);
      return Buffer.from(await res.arrayBuffer());
    }
    throw new Error(`gave up after repeated 429/5xx on ${u.pathname}`);
  }
}

// ---------- store facts (description, material, care, sizes, fit) ----------
// Only what the store itself publishes. Missing stays null: nothing is guessed.

const FIT_WORDS = [
  ['oversized', /\b(oversized?|oversize fit|boxy)\b/i],
  ['relaxed', /\b(relaxed|loose)(?: fit)?\b/i],
  ['wide-leg', /\b(wide[- ]leg|wide fit|palazzo)\b/i],
  ['slim', /\b(slim|skinny)(?: fit)?\b/i],
  ['straight', /\bstraight(?:[- ]leg| fit)\b/i],
  ['cropped', /\bcropped\b/i],
  ['regular', /\bregular fit\b/i],
  ['fitted', /\b(fitted|bodycon|tight[- ]fitting)\b/i],
];

export function stripHtml(html, max = 2000) {
  if (!html) return null;
  const text = String(html)
    .replace(/<(br|\/p|\/li|\/div)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .split('\n')
    .filter((line) => !/^model height\b/i.test(line)) // about the photo, not the product
    .join('\n')
    .trim();
  return text ? text.slice(0, max) : null;
}

/** "95% cotton, 5% elastane"; parts other than the outer shell are named. */
export function materialText(comp) {
  const parts = Array.isArray(comp)
    ? comp.map((p) => ({ name: null, items: (p.composition || []).map((c) => [c.percentage, c.name]) }))
    : (comp?.parts || []).flatMap((p) => {
        const own = { name: p.description, items: (p.components || []).map((c) => [c.percentage, c.material]) };
        // Some parts split into areas (main fabric 90%, secondary fabric 10%): the first area speaks for the part.
        const areas = (p.areas || []).map((a, i) => ({
          name: i === 0 ? p.description : a.description,
          items: (a.components || []).map((c) => [c.percentage, c.material]),
        }));
        return own.items.length ? [own, ...areas] : areas.length ? areas : [own];
      });
  const lines = parts
    .map((p) => {
      const list = p.items
        .filter(([pct, m]) => m && parseFloat(pct) !== 0)
        .map(([pct, m]) => `${String(pct ?? '').replace(/%?$/, pct != null && pct !== '' ? '%' : '')} ${String(m).toLowerCase()}`.trim())
        .join(', ');
      if (!list) return null;
      return p.name && !/outer shell/i.test(p.name) ? `${p.name.toLowerCase()}: ${list}` : list;
    })
    .filter(Boolean);
  const unique = [...new Set(lines)];
  return unique.length ? unique.join('; ') : null;
}

export function careText(care) {
  const list = (Array.isArray(care) ? care : []).map((c) => c?.description).filter(Boolean);
  return list.length ? list.join('; ') : null;
}

/** A fit the store names in the product name or description. */
export function fitOf(...texts) {
  const text = texts.filter(Boolean).join(' ');
  return FIT_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}

function sizesOf(colors) {
  const names = [];
  for (const c of colors || []) for (const s of c.sizes || []) if (s?.name && !names.includes(s.name)) names.push(s.name);
  return names;
}

export function storeFacts({ name, description, composition, care, colors, sizes }) {
  const desc = stripHtml(description);
  return {
    description: desc,
    material: materialText(composition),
    care: careText(care),
    sizes: sizes ?? sizesOf(colors),
    fit: fitOf(name, desc),
  };
}

// ---------- Shopify ----------

export function normalizeShopify(brandKey, brand, p) {
  const prices = (p.variants || []).map((v) => shopifyPrice(v.price)).filter(Boolean);
  const compare = (p.variants || []).map((v) => shopifyPrice(v.compare_at_price)).filter(Boolean);
  const price = prices.length ? Math.min(...prices) : null;
  const original = compare.length ? Math.max(...compare) : null;
  return {
    brand: brand.name,
    brandKey,
    id: String(p.id),
    name: p.title,
    category: p.product_type || null,
    tags: Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
    price,
    originalPrice: original && price && original > price ? original : null,
    currency: 'IDR',
    colors: [],
    url: `${brand.origin}/products/${p.handle}`,
    images: (p.images || []).map((i) => i.src).filter(Boolean),
    ...storeFacts({
      name: p.title,
      description: p.body_html,
      sizes: shopifySizes(p),
    }),
  };
}

/** Values of the variant option named like "size", if any. */
function shopifySizes(p) {
  const opt = (p.options || []).find((o) => /size|ukuran/i.test(o?.name || ''));
  return opt ? (opt.values || []).map(String) : [];
}

async function scrapeShopify(brandKey, brand, client, perType, maxPages = 8) {
  const byType = new Map();
  for (let page = 1; page <= maxPages; page++) {
    let j;
    try {
      j = await client.get(`/products.json?limit=250&page=${page}`);
    } catch (e) {
      // Shopify stores rate-limit hard: keep the pages already read rather than lose them all.
      if (page === 1 || /403|robots/.test(e.message)) throw e;
      console.log(`  stopped at page ${page} (${e.message}); keeping what was read`);
      break;
    }
    console.log(`  page ${page}: ${j.products?.length ?? 0} products`);
    for (const p of j.products || []) {
      const type = shopifyType(p);
      if (!type) continue;
      const list = byType.get(type) || [];
      if (list.length < perType) list.push(tagProduct(normalizeShopify(brandKey, brand, p), type, null));
      byType.set(type, list);
    }
    if ((j.products?.length ?? 0) < 250) break;
  }
  const products = TYPES.flatMap((t) => byType.get(t.key) || []);
  const coverage = TYPES.filter((t) => byType.has(t.key)).map((t) => ({
    gender: null,
    type: t.key,
    path: 'product type',
    count: byType.get(t.key).length,
  }));
  return { products, coverage };
}

/** A Shopify product's clothing type: from its product type, else its title, else its tags. */
export function shopifyType(p) {
  const tags = Array.isArray(p.tags) ? p.tags.join(' ') : String(p.tags || '');
  return typesOf(p.product_type)[0] ?? typesOf(p.title)[0] ?? typesOf(tags)[0] ?? null;
}

// ---------- Zara ----------

export function zaraImages(product) {
  const urls = [];
  for (const color of product.detail?.colors || []) {
    for (const m of color.xmedia || []) {
      if (m.url) urls.push(m.url.replace('{width}', '1024'));
      else if (m.path && m.name) urls.push(`https://static.zara.net/photos//${m.path}/w/1024/${m.name}.jpg?ts=${m.timestamp ?? ''}`);
    }
  }
  // xmedia also holds videos (.m3u8 playlists); keep photos only.
  const photos = [...new Set(urls)].filter((u) => IMAGE_URL.test(u));
  return photos.length ? photos : harvestImageUrls(product);
}

export function normalizeZara(brand, p, category) {
  return {
    brand: brand.name,
    brandKey: 'zara',
    id: String(p.id),
    name: p.name,
    category,
    tags: [],
    price: inditexPrice(p.price),
    originalPrice: inditexPrice(p.oldPrice),
    currency: 'IDR',
    colors: (p.detail?.colors || []).map((c) => c.name).filter(Boolean),
    url: p.seo?.keyword && p.seo?.seoProductId ? `${brand.origin}${brand.locale}/${p.seo.keyword}-p${p.seo.seoProductId}.html` : null,
    images: zaraImages(p),
    // The list has no description; zaraDetails fills these from the product page.
    family: [p.familyName, p.subfamilyName].filter(Boolean).join(' / ') || null,
    ...storeFacts({ name: p.name, colors: p.detail?.colors }),
    _detailPath: p.seo?.keyword && p.seo?.seoProductId
      ? `${brand.locale}/${p.seo.keyword}-p${p.seo.seoProductId}.html?v1=${p.seo.discernProductId ?? ''}&ajax=true`
      : null,
  };
}

/** Facts from a Zara product page response (?ajax=true). */
export function zaraPageFacts(page, name) {
  const detail = page?.product?.detail || {};
  const color = detail.colors?.[0] || {};
  return storeFacts({
    name,
    description: color.description || detail.description || page?.product?.description,
    composition: detail.detailedComposition || color.detailedComposition,
    care: detail.care || color.care,
    colors: detail.colors,
  });
}

/** One request per product: Zara's list carries no description or fabric. */
async function zaraDetails(products, client) {
  let ok = 0;
  for (const p of products) {
    const detailPath = p._detailPath;
    delete p._detailPath;
    if (!detailPath) continue;
    try {
      const facts = zaraPageFacts(await client.get(detailPath), p.name);
      for (const [k, v] of Object.entries(facts)) if (v && (!Array.isArray(v) || v.length)) p[k] = v;
      ok++;
    } catch (e) {
      if (/403|robots/.test(e.message)) throw e;
    }
  }
  console.log(`  product pages read: ${ok}/${products.length}`);
}

/**
 * Walk each gender's menu, pick one entry per clothing type and take up to
 * perType products from it. fetchProducts(categoryId, need, seen) returns
 * normalized products; when an entry's page is empty the next candidate page
 * (its sub-pages) is tried, up to maxPages pages per type.
 */
async function scrapeByMenu(roots, fetchProducts, perType, maxPages = 5) {
  const seen = new Set();
  const byUrl = new Map(); // stores list each colour of an item separately, with one product page
  const products = [];
  const coverage = [];
  for (const root of roots) {
    const gender = genderOf(root.name);
    for (const pick of pickTypeCategories(root)) {
      const got = [];
      for (const id of pick.ids.slice(0, maxPages)) {
        if (got.length >= perType) break;
        let items;
        try {
          items = await fetchProducts(id, perType - got.length, seen);
        } catch (e) {
          if (/403|robots/.test(e.message)) throw e;
          continue; // an odd page (404, empty) should not sink the whole brand
        }
        for (const item of items) {
          if (got.length >= perType) break;
          if (!item.name || seen.has(item.id)) continue;
          seen.add(item.id);
          const same = item.url && byUrl.get(item.url);
          if (same) {
            mergeColour(same, item);
            continue;
          }
          if (item.url) byUrl.set(item.url, item);
          item.category = pick.path;
          got.push(tagProduct(item, pick.type, gender));
        }
      }
      products.push(...got);
      coverage.push({ gender, type: pick.type, path: pick.path, count: got.length });
    }
  }
  return { products, coverage };
}

/** Fold another colour of the same item (same product page) into the first one. */
export function mergeColour(into, other) {
  for (const c of other.colors || []) if (!into.colors.includes(c)) into.colors.push(c);
  for (const u of other.images || []) if (!into.images.includes(u)) into.images.push(u);
}

async function scrapeZara(brand, client, perType) {
  const tree = await client.get(`${brand.locale}/categories?ajax=true`);
  const roots = (tree.categories || []).filter((c) => genderOf(c.name));
  const result = await scrapeByMenu(roots, async (id) => {
    const j = await client.get(`${brand.locale}/category/${id}/products?ajax=true`);
    return (j.productGroups || [])
      .flatMap((g) => g.elements || [])
      .flatMap((e) => e.commercialComponents || [])
      .filter((p) => p?.id && p.name)
      .map((p) => normalizeZara(brand, p, null));
  }, perType);
  return result;
}

// ---------- Inditex itxrest (Pull&Bear, Bershka, Stradivarius, Massimo Dutti) ----------

export function normalizeInditex(brandKey, brand, p, category) {
  const summary = p.bundleProductSummaries?.[0] || p;
  const detail = summary.detail || p.detail || {};
  const colors = detail.colors || [];
  const size = colors[0]?.sizes?.[0] || {};
  const productUrl = summary.productUrl || p.productUrl;
  return {
    brand: brand.name,
    brandKey,
    id: String(p.id),
    name: p.name || summary.name,
    category,
    tags: [],
    price: inditexPrice(size.price),
    originalPrice: inditexPrice(size.oldPrice),
    currency: 'IDR',
    colors: colors.map((c) => c.name).filter(Boolean),
    url: productUrl ? `${brand.origin}${brand.locale}/${String(productUrl).replace(/^\//, '')}` : null,
    images: harvestImageUrls(p),
    family: [detail.familyInfo?.familyName, detail.subfamilyInfo?.subFamilyName].filter(Boolean).join(' / ') || null,
    ...storeFacts({
      name: p.name || summary.name,
      // Bershka often gives only a one-line description, on the colour.
      description: detail.longDescription || detail.description || colors[0]?.longDescription || colors[0]?.shortDescription,
      composition: detail.compositionDetail || colors[0]?.compositionDetail || detail.composition || colors[0]?.composition,
      care: detail.care,
      colors,
    }),
  };
}

async function scrapeInditex(brandKey, brand, client, perType) {
  let catalogId = brand.catalogId;
  if (!catalogId) {
    const store = await client.get(`/itxrest/2/catalog/store/${brand.storeId}?languageId=-1&appId=1`);
    catalogId = store.catalogs?.[0]?.id ?? store.catalogId;
    if (!catalogId) throw new Error('could not find the catalog id; set catalogId in BRANDS');
  }
  const base = `/itxrest/3/catalog/store/${brand.storeId}/${catalogId}`;
  const tree = await client.get(
    `/itxrest/2/catalog/store/${brand.storeId}/${catalogId}/category?languageId=-1&typeCatalog=1&appId=1`,
  );
  const roots = (tree.categories || []).filter((c) => genderOf(c.name));
  return scrapeByMenu(roots, async (id, need, seen) => {
    const j = await client.get(`${base}/category/${id}/product?languageId=-1&showProducts=false&appId=1`);
    // Ask for extra: the store returns empty entries for products it no longer sells.
    const ids = (j.productIds || []).filter((pid) => !seen.has(String(pid))).slice(0, Math.ceil(need * 1.5) + 2);
    const out = [];
    for (let i = 0; i < ids.length; i += 40) {
      const chunk = ids.slice(i, i + 40);
      const arr = await client.get(`${base}/productsArray?languageId=-1&productIds=${chunk.join('%2C')}&appId=1`);
      for (const p of arr.products || []) if (p?.id != null) out.push(normalizeInditex(brandKey, brand, p, null));
    }
    return out;
  }, perType);
}

// ---------- images ----------

async function downloadImages(products, client, dir, perProduct) {
  await fs.mkdir(dir, { recursive: true });
  for (const p of products) {
    p.localImages = [];
    for (const [n, url] of p.images.slice(0, perProduct).entries()) {
      const ext = (new URL(url).pathname.match(/\.(jpe?g|png|webp)$/i)?.[1] || 'jpg').toLowerCase();
      const file = path.join(dir, `${p.id}-${n + 1}.${ext}`);
      try {
        await fs.access(file);
      } catch {
        try {
          await fs.writeFile(file, await client.get(url, { json: false }));
        } catch (e) {
          console.warn(`  image skipped (${e.message})`);
          continue;
        }
      }
      p.localImages.push(path.relative(process.cwd(), file).replaceAll('\\', '/'));
    }
  }
}

// ---------- CLI ----------

/** One line per gender: the types found with their counts, then the types missing. */
export function coverageLines(coverage) {
  const lines = [];
  const genders = [...new Set(coverage.map((c) => c.gender))];
  for (const g of genders) {
    const rows = coverage.filter((c) => c.gender === g);
    const found = rows.filter((c) => c.count > 0);
    const have = new Set(found.map((c) => c.type));
    const missing = TYPES.filter((t) => !have.has(t.key)).map((t) => t.key);
    lines.push(
      `  ${g ?? 'all'}: ${found.map((c) => `${c.type} ${c.count}`).join(', ') || 'nothing'}` +
        (missing.length ? `\n    missing: ${missing.join(', ')}` : ''),
    );
  }
  return lines;
}

function parseArgs(argv) {
  const opts = { brands: [], perType: 10, limit: Infinity, images: false, imagesPerProduct: 1, details: true, delay: 1500, out: 'data/catalog' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--per-type') opts.perType = Number(argv[++i]);
    else if (a === '--limit') opts.limit = Number(argv[++i]);
    else if (a === '--images') opts.images = true;
    else if (a === '--images-per-product') opts.imagesPerProduct = Number(argv[++i]);
    else if (a === '--no-details') opts.details = false;
    else if (a === '--delay') opts.delay = Number(argv[++i]);
    else if (a === '--out') opts.out = argv[++i];
    else if (a === '--help' || a === '-h') opts.help = true;
    else opts.brands.push(a.toLowerCase());
  }
  if (!opts.brands.length) opts.brands = Object.keys(BRANDS);
  if (!(opts.perType > 0)) throw new Error('--per-type must be a positive number');
  return opts;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`Usage: node scripts/scrape-catalog.mjs [brand ...] [--per-type N] [--limit N] [--images]
                                     [--images-per-product N] [--delay ms] [--out dir]
  --per-type N  products per clothing type (and per gender where the store has both), default 10
  --limit N     cap per brand, default none
  --no-details  skip Zara's product pages (one request per product) that hold its descriptions
Brands: ${Object.keys(BRANDS).join(', ')}
Types:  ${TYPES.map((t) => t.key).join(', ')}`);
    return;
  }
  const unknown = opts.brands.filter((b) => !BRANDS[b]);
  if (unknown.length) throw new Error(`unknown brand(s): ${unknown.join(', ')}`);
  await fs.mkdir(opts.out, { recursive: true });

  const coverageFile = path.join(opts.out, 'coverage.json');
  const coverageAll = await readJson(coverageFile, {});
  let failed = false;
  for (const key of opts.brands) {
    const brand = BRANDS[key];
    // Shopify stores answer 429 quickly: give them at least 10 s between requests.
    const client = new Client(brand.origin, brand.kind === 'shopify' ? Math.max(opts.delay, 10000) : opts.delay);
    console.log(`${brand.name}:`);
    try {
      let result;
      if (brand.kind === 'shopify') result = await scrapeShopify(key, brand, client, opts.perType);
      else if (brand.kind === 'zara') result = await scrapeZara(brand, client, opts.perType);
      else result = await scrapeInditex(key, brand, client, opts.perType);
      const products = result.products.slice(0, opts.limit);
      if (brand.kind === 'zara' && opts.details) await zaraDetails(products, client);
      for (const p of products) delete p._detailPath;
      const scrapedAt = new Date().toISOString();
      for (const p of products) p.scrapedAt = scrapedAt;
      if (opts.images) {
        const clients = new Map();
        const imageClient = {
          get(u, o) {
            const origin = new URL(u).origin;
            if (!clients.has(origin)) clients.set(origin, new Client(origin, opts.delay));
            return clients.get(origin).get(u, o);
          },
        };
        await downloadImages(products, imageClient, path.join(opts.out, 'images', key), opts.imagesPerProduct);
      }
      await fs.writeFile(path.join(opts.out, `${key}.json`), JSON.stringify(products, null, 2));
      coverageAll[key] = { brand: brand.name, scrapedAt, types: result.coverage };
      const withImages = products.filter((p) => p.images.length).length;
      const withPrice = products.filter((p) => p.price).length;
      console.log(`  ${products.length} products (${withPrice} with price, ${withImages} with images)`);
      for (const line of coverageLines(result.coverage)) console.log(line);
    } catch (e) {
      console.log(`  failed: ${e.message}`);
      failed = true;
    }
  }
  await fs.writeFile(coverageFile, JSON.stringify(coverageAll, null, 2));

  // all.json holds every brand on disk, not only the ones scraped this run.
  const all = [];
  for (const key of Object.keys(BRANDS)) all.push(...(await readJson(path.join(opts.out, `${key}.json`), [])));
  await fs.writeFile(path.join(opts.out, 'all.json'), JSON.stringify(all, null, 2));
  console.log(`\n${all.length} products in ${path.join(opts.out, 'all.json')}; coverage in ${coverageFile}`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
