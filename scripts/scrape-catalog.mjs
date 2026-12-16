#!/usr/bin/env node
// Scrape fashion product catalogues (name, price, images, link) from the
// Indonesian sites of a few stores, for building post ideas.
//
//   node scripts/scrape-catalog.mjs                  # every brand, 100 products each
//   node scripts/scrape-catalog.mjs zara erigo --limit 50 --images
//
// Output: data/catalog/<brand>.json, data/catalog/all.json and, with --images,
// data/catalog/images/<brand>/. It reads robots.txt and skips paths it
// disallows, waits between requests, and stops on a brand that refuses access
// (403) instead of retrying. Uniqlo is left out: it refuses non-browser requests.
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
      const res = await fetch(this.origin + '/robots.txt', { headers: { 'user-agent': USER_AGENT } });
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
        await sleep((Number.isFinite(after) && after > 0 ? after : 5 * 2 ** attempt) * 1000);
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
  };
}

async function scrapeShopify(brandKey, brand, client, limit) {
  const out = [];
  for (let page = 1; out.length < limit; page++) {
    const j = await client.get(`/products.json?limit=250&page=${page}`);
    if (!j.products?.length) break;
    for (const p of j.products) out.push(normalizeShopify(brandKey, brand, p));
  }
  return out.slice(0, limit);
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
  };
}

async function scrapeZara(brand, client, limit, categoryIds) {
  let targets = categoryIds.map((id) => ({ id, name: String(id) }));
  if (!targets.length) {
    const tree = await client.get(`${brand.locale}/categories?ajax=true`);
    for (const top of tree.categories || []) {
      if (!/^(WOMAN|MAN)$/i.test(top.name)) continue;
      const sub = (top.subcategories || []).find((s) => /NEW COLLECTION/i.test(s.name));
      if (sub) targets.push({ id: sub.id, name: `${top.name} / ${sub.name}` });
    }
  }
  const seen = new Map();
  const perCategory = Math.ceil(limit / Math.max(targets.length, 1));
  for (const cat of targets) {
    const j = await client.get(`${brand.locale}/category/${cat.id}/products?ajax=true`);
    const items = (j.productGroups || []).flatMap((g) => g.elements || []).flatMap((e) => e.commercialComponents || []);
    let taken = 0;
    for (const p of items) {
      if (taken >= perCategory) break;
      if (!p?.id || !p.name || seen.has(p.id)) continue;
      seen.set(p.id, normalizeZara(brand, p, cat.name));
      taken++;
    }
  }
  return [...seen.values()].slice(0, limit);
}

// ---------- Inditex itxrest (Pull&Bear, Bershka, Stradivarius, Massimo Dutti) ----------

function leafCategories(node, trail, out) {
  const subs = (node.subcategories || []).filter((s) => s.name && !/SALE|BEAUTY|GIFT|^-$|DIVIDER/i.test(s.name));
  if (!subs.length) out.push({ id: node.id, name: trail.join(' / ') });
  for (const s of subs) leafCategories(s, [...trail, s.name], out);
  return out;
}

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
  };
}

async function scrapeInditex(brandKey, brand, client, limit, categoryIds) {
  let catalogId = brand.catalogId;
  if (!catalogId) {
    const store = await client.get(`/itxrest/2/catalog/store/${brand.storeId}?languageId=-1&appId=1`);
    catalogId = store.catalogs?.[0]?.id ?? store.catalogId;
    if (!catalogId) throw new Error('could not find the catalog id; set catalogId in BRANDS');
  }
  const base = `/itxrest/3/catalog/store/${brand.storeId}/${catalogId}`;
  let targets = categoryIds.map((id) => ({ id, name: String(id) }));
  if (!targets.length) {
    const tree = await client.get(
      `/itxrest/2/catalog/store/${brand.storeId}/${catalogId}/category?languageId=-1&typeCatalog=1&appId=1`,
    );
    for (const top of tree.categories || []) {
      if (!/^(WOMAN|MAN|WOMEN|MEN)$/i.test(top.name)) continue;
      const coll = (top.subcategories || []).find((s) => /COLLECTION|CLOTHING|NEW/i.test(s.name)) || top;
      targets.push(...leafCategories(coll, [top.name, coll.name], []).slice(0, 4));
    }
  }
  const ids = new Map();
  const perCategory = Math.ceil(limit / Math.max(targets.length, 1));
  for (const cat of targets) {
    const j = await client.get(`${base}/category/${cat.id}/product?languageId=-1&showProducts=false&appId=1`);
    let taken = 0;
    for (const id of j.productIds || []) {
      if (taken >= perCategory) break;
      if (!ids.has(id)) {
        ids.set(id, cat.name);
        taken++;
      }
    }
  }
  const all = [...ids.keys()].slice(0, limit);
  const out = [];
  for (let i = 0; i < all.length; i += 40) {
    const chunk = all.slice(i, i + 40);
    const j = await client.get(`${base}/productsArray?languageId=-1&productIds=${chunk.join('%2C')}&appId=1`);
    for (const p of j.products || []) {
      const item = normalizeInditex(brandKey, brand, p, ids.get(p.id) ?? null);
      if (item.name) out.push(item);
    }
  }
  return out;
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

function parseArgs(argv) {
  const opts = { brands: [], limit: 100, images: false, imagesPerProduct: 1, delay: 1500, out: 'data/catalog', categories: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--limit') opts.limit = Number(argv[++i]);
    else if (a === '--images') opts.images = true;
    else if (a === '--images-per-product') opts.imagesPerProduct = Number(argv[++i]);
    else if (a === '--delay') opts.delay = Number(argv[++i]);
    else if (a === '--out') opts.out = argv[++i];
    else if (a === '--category') opts.categories.push(Number(argv[++i]));
    else if (a === '--help' || a === '-h') opts.help = true;
    else opts.brands.push(a.toLowerCase());
  }
  if (!opts.brands.length) opts.brands = Object.keys(BRANDS);
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`Usage: node scripts/scrape-catalog.mjs [brand ...] [--limit N] [--images] [--images-per-product N]
                                     [--delay ms] [--category id ...] [--out dir]
Brands: ${Object.keys(BRANDS).join(', ')}`);
    return;
  }
  const unknown = opts.brands.filter((b) => !BRANDS[b]);
  if (unknown.length) throw new Error(`unknown brand(s): ${unknown.join(', ')}`);
  await fs.mkdir(opts.out, { recursive: true });

  const all = [];
  const summary = [];
  for (const key of opts.brands) {
    const brand = BRANDS[key];
    const client = new Client(brand.origin, opts.delay);
    process.stdout.write(`${brand.name}: `);
    try {
      let products;
      if (brand.kind === 'shopify') products = await scrapeShopify(key, brand, client, opts.limit);
      else if (brand.kind === 'zara') products = await scrapeZara(brand, client, opts.limit, opts.categories);
      else products = await scrapeInditex(key, brand, client, opts.limit, opts.categories);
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
      all.push(...products);
      const withImages = products.filter((p) => p.images.length).length;
      const withPrice = products.filter((p) => p.price).length;
      console.log(`${products.length} products (${withPrice} with price, ${withImages} with images)`);
      summary.push({ brand: brand.name, products: products.length, withPrice, withImages });
    } catch (e) {
      console.log(`failed: ${e.message}`);
      summary.push({ brand: brand.name, error: e.message });
    }
  }
  await fs.writeFile(path.join(opts.out, 'all.json'), JSON.stringify(all, null, 2));
  console.log(`\n${all.length} products written to ${path.join(opts.out, 'all.json')}`);
  if (summary.some((s) => s.error)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
