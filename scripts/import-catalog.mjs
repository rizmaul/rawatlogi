#!/usr/bin/env node
// Import scraped products (data/catalog/*.json from scrape-catalog.mjs) into Copy Their Style
// through its MCP endpoint, so every record passes the app's own validation.
//
//   node scripts/import-catalog.mjs --dry-run           # show what would change
//   node scripts/import-catalog.mjs                     # local dev server (npm run dev)
//   node scripts/import-catalog.mjs zara erigo --photos 3
//   node scripts/import-catalog.mjs --target prod       # production, token PROD_MCP_TOKEN
//
// Brands are matched by name (case-insensitive) and created when missing. Products are matched
// by their store page (listingUrl): a match is updated (name, price, colours, category, notes),
// never duplicated, and keeps its photos. Products need an affiliate link in Copy Their Style;
// until there is one, the brand's own product page is used and the notes say so.
//
// The token is read from .dev.vars (MCP_TOKEN, or PROD_MCP_TOKEN for --target prod) or from the
// COPYTHEIRSTYLE_MCP_TOKEN environment variable, and is never printed.

import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Facts about each scraped brand: where it is from and its official site. */
export const BRAND_FACTS = {
  zara: { origin: 'international', website: 'https://www.zara.com/id/' },
  pullandbear: { origin: 'international', website: 'https://www.pullandbear.com/id/' },
  bershka: { origin: 'international', website: 'https://www.bershka.com/id/' },
  stradivarius: { origin: 'international', website: 'https://www.stradivarius.com/id/' },
  massimodutti: { origin: 'international', website: 'https://www.massimodutti.com/id/' },
  erigo: { origin: 'local', website: 'https://erigostore.co.id/' },
  cottonink: { origin: 'local', website: 'https://cottonink.co.id/' },
  thisisapril: { origin: 'local', website: 'https://www.thisisapril.com/' },
  buttonscarves: { origin: 'local', website: 'https://www.buttonscarves.com/' },
  thenblank: { origin: 'local', website: 'https://thenblank.com/' },
};

/** Scraper clothing type -> Copy Their Style category. */
export const CATEGORY_OF_TYPE = {
  't-shirts': 'Tops',
  sweatshirts: 'Tops',
  shirts: 'Tops',
  tops: 'Tops',
  knitwear: 'Tops',
  jackets: 'Outerwear',
  jeans: 'Bottoms',
  trousers: 'Bottoms',
  shorts: 'Bottoms',
  skirts: 'Bottoms',
  dresses: 'Dresses',
  suits: 'Other',
  shoes: 'Shoes',
  bags: 'Bags',
  accessories: 'Accessories',
};

const rupiah = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** The Copy Their Style product fields for one scraped product (without brandId and photos). */
/** The store description's first sentence, if it fits on a product card. */
export function cardLine(description, max = 160) {
  const first = String(description || '').split('\n')[0].match(/^.*?[.!?](?=\s|$)/)?.[0] ?? String(description || '').split('\n')[0];
  return first && first.length <= max ? first.trim() : '';
}

/** A tags.json entry as the product's styleTags field (null when untagged). */
export function styleTagsOf(entry) {
  if (!entry?.tags) return null;
  return {
    ...entry.tags,
    source: entry.source === 'user' ? 'user' : 'ai-photo',
    model: entry.model || '',
    taggedAt: entry.taggedAt || null,
    flags: (entry.flags || []).slice(0, 10),
  };
}

export function productFields(p, tagEntry = null) {
  const notes = [
    // no date here: a re-import of an unchanged product should change nothing
    `Imported from the ${p.brand} official store.`,
    `affiliateUrl is the brand's own product page, not an affiliate link: replace it when you have one.`,
    [p.typeLabel && `Type: ${p.typeLabel}`, p.gender && `for ${p.gender}`].filter(Boolean).join(', '),
    p.category && `Store category: ${p.category}`,
    p.originalPrice && p.price && `On sale: ${rupiah(p.price)}, was ${rupiah(p.originalPrice)}.`,
    p.family && `Store family: ${p.family}`,
    p.fit && `Fit (store): ${p.fit}`,
    p.care && `Care: ${p.care}`,
  ].filter(Boolean);
  return {
    name: clip(String(p.name).trim(), 180),
    variant: '',
    category: CATEGORY_OF_TYPE[p.type] ?? 'Other',
    marketplace: 'other',
    affiliateUrl: p.url,
    listingUrl: p.url,
    colors: clip((p.colors || []).join(', '), 500),
    price: p.price ?? null,
    sizes: clip((p.sizes || []).join(', '), 500),
    material: clip(p.material || '', 1000),
    description: clip(p.description || '', 6000),
    shortDescription: cardLine(p.description),
    styleTags: styleTagsOf(tagEntry),
    notes: clip(notes.join('\n'), 6000),
  };
}

/** Fields that differ between what is stored and what the scrape says (name, price, colours…). */
export function changedFields(stored, fields) {
  const keys = ['name', 'category', 'colors', 'price', 'listingUrl'];
  const out = {};
  for (const k of keys) if (JSON.stringify(stored[k] ?? null) !== JSON.stringify(fields[k] ?? null)) out[k] = fields[k];
  // Tags the user set by hand stay; AI tags follow the latest tagging run (timestamps aside).
  const canon = (t) => t && JSON.stringify(Object.keys(t).filter((k) => k !== 'taggedAt').sort().map((k) => [k, t[k]]));
  const same = (a, b) => canon(a) === canon(b);
  if (stored.styleTags?.source !== 'user' && fields.styleTags && !same(stored.styleTags, fields.styleTags)) out.styleTags = fields.styleTags;
  // Store text only fills empty fields: once there, it is the user's to edit.
  for (const k of ['description', 'material', 'sizes', 'shortDescription'])
    if (!String(stored[k] ?? '').trim() && fields[k]) out[k] = fields[k];
  // Keep notes the user wrote below ours: only refresh when the import's own notes changed.
  // Rebuilt as our lines plus the user's own lines; old import lines that no longer apply drop out.
  const own = String(stored.notes || '').split('\n').filter((l) => l && !isImportNote(l));
  const notes = clip([fields.notes, ...own].filter(Boolean).join('\n'), 6000);
  if (notes !== String(stored.notes || '')) out.notes = notes;
  return out;
}
const isImportNote = (line) =>
  /^(Imported from the |affiliateUrl is the brand's own|Type: |for (women|men)$|Store category: |On sale: |Store family: |Fit \(store\): |Care: |Style tags \(AI|Feel \(AI\): |Tag check: )/.test(line);

// ---------- MCP client ----------

function readVar(name) {
  if (process.env.COPYTHEIRSTYLE_MCP_TOKEN) return process.env.COPYTHEIRSTYLE_MCP_TOKEN;
  let vars = '';
  try {
    vars = readFileSync(path.join(ROOT, '.dev.vars'), 'utf8');
  } catch {
    throw new Error('No .dev.vars: run npm run setup, or set COPYTHEIRSTYLE_MCP_TOKEN.');
  }
  const token = vars.match(new RegExp(`^${name}\\s*=\\s*"?([^"\\r\\n]+)"?`, 'm'))?.[1];
  if (!token) throw new Error(`${name} is missing in .dev.vars.`);
  return token;
}

function target(name) {
  if (name === 'local') return { url: process.env.COPYTHEIRSTYLE_MCP_URL || 'http://127.0.0.1:8787/mcp/copytheirstyle', token: readVar('MCP_TOKEN') };
  if (name === 'prod') {
    const mcp = JSON.parse(readFileSync(path.join(ROOT, '.mcp.json'), 'utf8'));
    const url = process.env.COPYTHEIRSTYLE_MCP_URL || mcp.mcpServers?.['copytheirstyle-prod']?.url;
    if (!url) throw new Error('No production URL: set COPYTHEIRSTYLE_MCP_URL.');
    return { url, token: readVar('PROD_MCP_TOKEN') };
  }
  throw new Error('--target must be local or prod');
}

class Mcp {
  constructor({ url, token }) {
    this.url = url;
    this.token = token;
    this.id = 0;
  }
  async call(name, args = {}) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++this.id, method: 'tools/call', params: { name, arguments: args } }),
      signal: AbortSignal.timeout(120000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) throw new Error(body?.error?.message || `MCP HTTP ${res.status}`);
    if (body.error) throw new Error(body.error.message);
    const text = body.result?.content?.[0]?.text ?? '';
    if (body.result?.isError) throw new Error(text || `${name} failed`);
    return text ? JSON.parse(text) : null;
  }
}

// ---------- images ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastDownload = 0;

async function imageBase64(p, n, delayMs) {
  const local = p.localImages?.[n];
  if (local) {
    try {
      const bytes = await fs.readFile(path.resolve(ROOT, local));
      if (bytes.length <= MAX_IMAGE_BYTES && isImage(bytes)) return bytes.toString('base64');
    } catch {
      // fall through to the remote copy
    }
  }
  const url = p.images?.[n];
  if (!url || !/^https:\/\//.test(url)) return null;
  const wait = lastDownload + delayMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastDownload = Date.now();
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(30000) });
  if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  return bytes.length <= MAX_IMAGE_BYTES && isImage(bytes) ? bytes.toString('base64') : null;
}

/** JPEG, PNG or WebP by magic bytes (what Copy Their Style accepts). */
export function isImage(b) {
  if (b.length < 12) return false;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return true;
  return b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
}

/**
 * Upload up to `count` photos in the store's order, the first as thumbnail. upload_image with a
 * productId puts the photo first and makes it the thumbnail, so the photos go up last to first.
 */
async function addPhotos(mcp, productId, p, count, delayMs) {
  let uploaded = 0;
  for (let n = Math.min(count, p.images?.length ?? 0, 20) - 1; n >= 0; n--) {
    let b64;
    try {
      b64 = await imageBase64(p, n, delayMs);
    } catch {
      b64 = null;
    }
    if (!b64) continue;
    await mcp.call('upload_image', { productId, imageBase64: b64 });
    uploaded++;
  }
  return uploaded;
}

// ---------- import ----------

function parseArgs(argv) {
  const opts = { brands: [], target: 'local', photos: 1, dryRun: false, limit: Infinity, dir: 'data/catalog', delay: 500 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target') opts.target = argv[++i];
    else if (a === '--photos') opts.photos = Number(argv[++i]);
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--limit') opts.limit = Number(argv[++i]);
    else if (a === '--dir') opts.dir = argv[++i];
    else if (a === '--delay') opts.delay = Number(argv[++i]);
    else if (a === '--help' || a === '-h') opts.help = true;
    else opts.brands.push(a.toLowerCase());
  }
  if (!(opts.photos >= 0 && opts.photos <= 20)) throw new Error('--photos must be 0-20');
  return opts;
}

async function loadScraped(dir, only) {
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json') && !['all.json', 'coverage.json', 'tags.json'].includes(f));
  const byBrand = new Map();
  for (const f of files) {
    const key = f.replace(/\.json$/, '');
    if (only.length && !only.includes(key)) continue;
    if (!BRAND_FACTS[key]) continue;
    const items = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
    // one product per store page: the store page is how a re-import finds the product again
    const urls = new Set();
    byBrand.set(
      key,
      items.filter((p) => p?.name && /^https?:\/\//.test(p.url || '') && !urls.has(p.url) && urls.add(p.url)),
    );
  }
  return byBrand;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`Usage: node scripts/import-catalog.mjs [brand ...] [--target local|prod] [--photos N] [--limit N]
                                     [--dry-run] [--dir data/catalog] [--delay ms]
  --photos N  photos per new product, first is the thumbnail (default 1; 0 for none)
  --limit N   products per brand (default all)`);
    return;
  }
  const scraped = await loadScraped(path.resolve(ROOT, opts.dir), opts.brands);
  if (!scraped.size) throw new Error(`No scraped brand files in ${opts.dir}. Run npm run scrape first.`);

  // Style tags from npm run catalog:tag, if any (AI output; written into notes, labelled).
  let tags = {};
  try {
    tags = JSON.parse(await fs.readFile(path.join(opts.dir, 'tags.json'), 'utf8'));
  } catch {}
  console.log(`${Object.keys(tags).length} products have style tags`);
  const mcp = new Mcp(target(opts.target));
  console.log(`Copy Their Style (${opts.target}): reading the workspace…`);
  const backup = await mcp.call('export_workspace');
  const brandsByName = new Map(backup.brands.map((b) => [String(b.name).toLowerCase(), b]));
  const productsByUrl = new Map();
  for (const r of backup.records) {
    if (r.kind !== 'product') continue;
    const data = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    if (data.listingUrl) productsByUrl.set(data.listingUrl, { id: r.id, data });
  }
  console.log(`  ${backup.brands.length} brands, ${productsByUrl.size} products with a store link already there`);

  const totals = { created: 0, updated: 0, unchanged: 0, failed: 0, photos: 0 };
  for (const [key, items] of scraped) {
    const list = items.slice(0, opts.limit);
    const name = list[0]?.brand;
    if (!name) continue;
    let brand = brandsByName.get(name.toLowerCase());
    const counts = { created: 0, updated: 0, unchanged: 0, failed: 0 };
    if (!brand) {
      if (opts.dryRun) brand = { id: '(new)', name };
      else {
        const created = await mcp.call('create_brand', { name, ...BRAND_FACTS[key] });
        brand = { id: created.id, name };
        brandsByName.set(name.toLowerCase(), brand);
      }
      console.log(`${name}: brand ${opts.dryRun ? 'would be ' : ''}created`);
    }
    for (const p of list) {
      const fields = { ...productFields(p, tags[`${p.brandKey}:${p.id}`]), brandId: brand.id };
      const existing = productsByUrl.get(p.url);
      try {
        if (existing) {
          const changes = changedFields(existing.data, fields);
          if (existing.data.brandId !== brand.id) changes.brandId = brand.id;
          if (!Object.keys(changes).length) {
            counts.unchanged++;
            continue;
          }
          if (!opts.dryRun) await mcp.call('update_product', { productId: existing.id, ...changes });
          counts.updated++;
        } else {
          if (!opts.dryRun) {
            const created = await mcp.call('create_product', { ...fields, confirmed: false });
            productsByUrl.set(p.url, { id: created.id, data: created.data });
            if (opts.photos > 0) totals.photos += await addPhotos(mcp, created.id, p, opts.photos, opts.delay);
          }
          counts.created++;
        }
      } catch (e) {
        counts.failed++;
        console.log(`  failed: ${p.name} (${e.message})`);
      }
    }
    console.log(
      `${name}: ${counts.created} created, ${counts.updated} updated, ${counts.unchanged} unchanged` +
        (counts.failed ? `, ${counts.failed} failed` : ''),
    );
    for (const k of Object.keys(counts)) totals[k] += counts[k];
  }
  console.log(
    `\n${opts.dryRun ? 'Dry run: ' : ''}${totals.created} created, ${totals.updated} updated, ${totals.unchanged} unchanged, ` +
      `${totals.failed} failed${opts.dryRun ? '' : `; ${totals.photos} photos uploaded`}.`,
  );
  if (totals.failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
