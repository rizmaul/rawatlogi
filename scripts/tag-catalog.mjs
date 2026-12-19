#!/usr/bin/env node
// Give each scraped product a fixed set of style tags (colour family,
// formality, aesthetic, silhouette, season, occasions, a one-line feel),
// read by Gemini from the product photo plus what the store says.
//
//   node scripts/tag-catalog.mjs --dry-run            # count and cost estimate, no calls
//   node scripts/tag-catalog.mjs zara --limit 20      # tag 20 Zara products
//   node scripts/tag-catalog.mjs                      # every brand on disk
//
// Tags are AI output, not brand facts. They live apart from the scrape, in
// data/catalog/tags.json, keyed by brand and product id, with the model,
// prompt version and date, so a re-scrape never loses them and a re-run only
// tags new or changed products (cache key: id + first image + prompt version).
// Where the store names a fit, that fit wins over the model's silhouette.
//
// Credentials: GEMINI_API_KEY from the environment, else from .dev.vars (the
// key Copy Their Style already uses). The key is never printed. Model:
// gemini-3.5-flash-lite, or GEMINI_TEXT_MODEL / --model.

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { aestheticKeys } from '../shared/copytheirstyle/brand.ts';
import {
  colorFamilies,
  occasions,
  patterns,
  seasons,
  silhouettes,
  styleRoles,
  tagValuesSchema,
} from '../shared/copytheirstyle/styleTags.ts';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
export const PROMPT_VERSION = 3;
// Same Interactions endpoint and revision as worker/copytheirstyle/gemini.ts.
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';

// The vocabulary is shared with Copy Their Style, which stores the tags on each product.
export const ROLES = Object.keys(styleRoles);
export const COLOR_FAMILIES = Object.keys(colorFamilies);
export const PATTERNS = Object.keys(patterns);
export const SILHOUETTES = Object.keys(silhouettes);
export const SEASONS = Object.keys(seasons);
export const OCCASIONS = Object.keys(occasions);
export const TagSchema = tagValuesSchema;

/** TagSchema as JSON Schema, for Gemini's structured output. */
export const TAG_JSON_SCHEMA = {
  type: 'object',
  properties: {
    role: { type: 'string', enum: ROLES },
    colorFamily: { type: 'string', enum: COLOR_FAMILIES },
    primaryColor: { type: 'string', description: 'The main colour in one or two plain words, e.g. "light blue"' },
    pattern: { type: 'string', enum: PATTERNS },
    formality: { type: 'integer', minimum: 1, maximum: 5, description: '1 lounge, 2 casual, 3 smart casual, 4 office, 5 formal' },
    aesthetics: { type: 'array', items: { type: 'string', enum: aestheticKeys }, minItems: 1, maxItems: 2 },
    silhouette: { type: 'string', enum: SILHOUETTES },
    season: { type: 'string', enum: SEASONS },
    occasions: { type: 'array', items: { type: 'string', enum: OCCASIONS }, minItems: 1, maxItems: 3 },
    feel: { type: 'string', description: 'One short sentence on the mood of the piece and what it pairs with' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
  },
  required: ['role', 'colorFamily', 'primaryColor', 'pattern', 'formality', 'aesthetics', 'silhouette', 'season', 'occasions', 'feel', 'confidence'],
};

/** The role a scraper clothing type implies, to cross-check the model. */
export const ROLE_OF_TYPE = {
  't-shirts': 'top', sweatshirts: 'top', shirts: 'top', tops: 'top', knitwear: 'top',
  jackets: 'outer', suits: 'outer',
  jeans: 'bottom', trousers: 'bottom', shorts: 'bottom', skirts: 'bottom',
  dresses: 'one-piece', shoes: 'shoes', bags: 'bag', accessories: 'accessory',
};

const SYSTEM = `You tag fashion products for an outfit-building tool. You see one product photo and the store's own text.
Rules:
- Describe the product itself, not the model wearing it or the background.
- The store's text is fact: never contradict its fabric, fit or description. If the store names a fit, use it for silhouette.
- colorFamily: neutral = beige, cream, grey, navy, khaki; earth = brown, olive, rust, camel, terracotta; bold = bright or saturated; print = more than one dominant colour or an all-over pattern.
- formality: 1 lounge/sleep, 2 casual, 3 smart casual, 4 office, 5 formal or party wear.
- aesthetics: 1 or 2 of ${aestheticKeys.join(', ')}. "korean" means the clean, layered Korean street look; "modest" means covered arms and legs, loose cuts.
- season: warm for light fabrics and short sleeves (fits a tropical climate), cool for wool, heavy knits and coats, all otherwise.
- feel: one plain sentence, no hype, no brand claims.
- confidence: low if the photo is unclear, shows several items, or the product is hard to read.`;

export function tagKey(p) {
  return `${p.brandKey}:${p.id}`;
}

export function cacheKey(p) {
  return `${p.id}|${p.images?.[0] ?? ''}|v${PROMPT_VERSION}`;
}

export function productText(p) {
  const lines = [
    `Name: ${p.name}`,
    `Brand: ${p.brand}`,
    p.typeLabel || p.type ? `Store category type: ${p.typeLabel || p.type}` : null,
    p.gender ? `For: ${p.gender}` : null,
    p.family ? `Store family: ${p.family}` : null,
    p.colors?.length ? `Colours: ${p.colors.join(', ')}` : null,
    p.fit ? `Fit (store): ${p.fit}` : null,
    p.material ? `Material: ${p.material}` : null,
    p.description ? `Description: ${p.description.slice(0, 800)}` : null,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Apply the store-fact-wins rule and cross-checks. Returns the tags to keep
 * and a list of flags for review.
 */
export function reconcile(p, tags) {
  const out = { ...tags };
  const flags = [];
  if (p.fit && SILHOUETTES.includes(p.fit) && out.silhouette !== p.fit) {
    flags.push(`silhouette ${out.silhouette} → ${p.fit} (store)`);
    out.silhouette = p.fit;
  }
  const expected = ROLE_OF_TYPE[p.type];
  if (expected && out.role !== expected && !(expected === 'top' && out.role === 'outer')) {
    flags.push(`role ${out.role} but scraper type ${p.type}`);
  }
  if (out.confidence === 'low') flags.push('low confidence');
  return { tags: out, flags };
}

const MEDIA_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

export function mediaTypeOf(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes.slice(0, 4).toString() === 'RIFF' && bytes.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (bytes.slice(0, 3).toString() === 'GIF') return 'image/gif';
  return null;
}

/** The first photo as base64: the downloaded file if there is one, else fetched from the store. */
async function imageOf(p) {
  let bytes;
  if (p.localImages?.[0]) {
    bytes = await fs.readFile(p.localImages[0]).catch(() => null);
  }
  // A store sometimes drops a photo: try the next ones (up to 3).
  let lastError = null;
  for (const url of bytes ? [] : (p.images || []).slice(0, 3)) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) }).catch((e) => ({ ok: false, status: e.name }));
    if (res.ok) {
      bytes = Buffer.from(await res.arrayBuffer());
      break;
    }
    lastError = `image HTTP ${res.status}`;
  }
  if (!bytes && lastError) throw new Error(lastError);
  if (!bytes) throw new Error('no image');
  const media = mediaTypeOf(bytes) || MEDIA_TYPES[path.extname(new URL(p.images?.[0] || 'file:/x.jpg').pathname).toLowerCase()];
  if (!media) throw new Error('not an image');
  if (bytes.length > 4.5 * 1024 * 1024) throw new Error('image over 4.5 MB');
  return { media, data: bytes.toString('base64') };
}

/** The final text of an Interactions response (thought steps skipped). */
export function textIn(response) {
  if (typeof response?.output_text === 'string' && response.output_text.trim()) return response.output_text;
  const steps = Array.isArray(response?.steps) ? response.steps : Array.isArray(response?.outputs) ? response.outputs : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (!step || step.type === 'thought' || step.thought === true) continue;
    const content = Array.isArray(step.content) ? step.content : step.type === 'text' ? [step] : [];
    const text = content.filter((c) => c?.type === 'text' && typeof c.text === 'string' && c.thought !== true).map((c) => c.text).join('');
    if (text.trim()) return text;
  }
  return '';
}

class RateLimited extends Error {}

async function tagOne(cfg, p) {
  const img = await imageOf(p);
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey, 'Api-Revision': API_REVISION },
      body: JSON.stringify({
        model: cfg.model,
        system_instruction: SYSTEM,
        input: [
          { type: 'image', mime_type: img.media, data: img.data },
          { type: 'text', text: productText(p) },
        ],
        response_format: { type: 'text', mime_type: 'application/json', schema: TAG_JSON_SCHEMA },
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    throw new Error(`could not reach Gemini (${e.name})`);
  }
  const body = await res.json().catch(() => null);
  if (res.status === 429) throw new RateLimited('rate limited (429)');
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${String(body?.error?.message ?? '').slice(0, 200)}`);
  if (body?.status === 'failed') throw new Error('Gemini failed: ' + String(body?.error?.message ?? 'no reason given').slice(0, 200));
  const text = textIn(body).trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  if (!text) throw new Error(body?.status === 'incomplete' ? 'stopped before finishing' : 'no text (possibly blocked)');
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('unreadable JSON');
  }
  const parsed = TagSchema.safeParse(json);
  if (!parsed.success) throw new Error(`invalid tags: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`);
  return { tags: parsed.data, usage: body?.usage ?? null };
}

/** GEMINI_API_KEY from the environment, else from .dev.vars. Never printed. */
async function geminiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const text = await fs.readFile('.dev.vars', 'utf8').catch(() => '');
  const m = text.match(/^\s*GEMINI_API_KEY\s*=\s*"?([^"\r\n]+)"?/m);
  return m ? m[1].trim() : null;
}

function parseArgs(argv) {
  const opts = { brands: [], limit: Infinity, dryRun: false, concurrency: 2, dir: 'data/catalog', force: false, model: process.env.GEMINI_TEXT_MODEL || DEFAULT_MODEL };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--limit') opts.limit = Number(argv[++i]);
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--concurrency') opts.concurrency = Number(argv[++i]);
    else if (a === '--dir') opts.dir = argv[++i];
    else if (a === '--force') opts.force = true;
    else if (a === '--model') opts.model = argv[++i];
    else if (a === '--help' || a === '-h') opts.help = true;
    else opts.brands.push(a.toLowerCase());
  }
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
    console.log(`Usage: node scripts/tag-catalog.mjs [brand ...] [--limit N] [--dry-run] [--concurrency N] [--force] [--model id] [--dir data/catalog]
  --dry-run   count what would be tagged and estimate the cost; no API calls
  --force     re-tag products that already have current tags`);
    return;
  }
  const files = (await fs.readdir(opts.dir)).filter((f) => f.endsWith('.json') && !['all.json', 'coverage.json', 'tags.json'].includes(f));
  const brands = opts.brands.length ? opts.brands : files.map((f) => f.replace(/\.json$/, ''));
  const tagsFile = path.join(opts.dir, 'tags.json');
  const store = await readJson(tagsFile, {});

  const todo = [];
  for (const b of brands) {
    for (const p of await readJson(path.join(opts.dir, `${b}.json`), [])) {
      if (!p.name || !p.images?.length) continue;
      const cur = store[tagKey(p)];
      if (!opts.force && cur?.cacheKey === cacheKey(p)) continue;
      todo.push(p);
    }
  }
  const batch = todo.slice(0, opts.limit);
  console.log(`${batch.length} to tag (${todo.length} untagged or changed) with ${opts.model}.`);
  if (opts.dryRun || !batch.length) return;
  const apiKey = await geminiKey();
  if (!apiKey) throw new Error('No GEMINI_API_KEY in the environment or .dev.vars');
  const cfg = { apiKey, model: opts.model };

  let done = 0;
  let failed = 0;
  let flagged = 0;
  let pause = 0; // shared back-off after a 429
  let saving = Promise.resolve();
  const save = () => (saving = saving.then(() => fs.writeFile(tagsFile, JSON.stringify(store, null, 2))));
  const queue = [...batch];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function worker() {
    while (queue.length) {
      const p = queue.shift();
      let attempt = 0;
      for (;;) {
        if (pause > Date.now()) await sleep(pause - Date.now());
        try {
          const { tags: raw } = await tagOne(cfg, p);
          const { tags, flags } = reconcile(p, raw);
          store[tagKey(p)] = {
            brandKey: p.brandKey,
            id: p.id,
            name: p.name,
            cacheKey: cacheKey(p),
            source: 'ai-photo',
            model: cfg.model,
            promptVersion: PROMPT_VERSION,
            taggedAt: new Date().toISOString(),
            tags,
            flags,
          };
          if (flags.length) flagged++;
          done++;
          if (done % 20 === 0) {
            console.log(`  ${done}/${batch.length} tagged`);
            await save();
          }
        } catch (e) {
          if (e instanceof RateLimited && attempt < 5) {
            attempt++;
            pause = Math.max(pause, Date.now() + 15000 * attempt);
            console.log(`  rate limited; waiting ${15 * attempt} s`);
            continue;
          }
          failed++;
          console.log(`  ${p.brandKey} ${p.id} failed: ${e.message}`);
          if (/HTTP (401|403)/.test(e.message)) queue.length = 0;
        }
        break;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, opts.concurrency) }, worker));
  await save();
  console.log(`\n${done} tagged, ${failed} failed, ${flagged} flagged for review. Saved to ${tagsFile}`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
