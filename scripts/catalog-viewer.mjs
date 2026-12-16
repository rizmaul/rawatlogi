#!/usr/bin/env node
// Local web page for browsing scraped products (data/catalog/*.json).
//
//   npm run catalog            # http://127.0.0.1:5180
//   npm run catalog -- --port 5181 --dir data/catalog
//
// Reads every <brand>.json on each page load, so products from a scrape that is
// still running show up after a refresh.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIR = path.resolve(ROOT, opt('--dir', 'data/catalog'));
const PORT = Number(opt('--port', process.env.PORT || 5180));
const PAGE = fileURLToPath(new URL('catalog-viewer.html', import.meta.url));

const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

async function loadProducts() {
  let files = [];
  try {
    files = (await fs.readdir(DIR)).filter((f) => f.endsWith('.json') && f !== 'all.json');
  } catch {
    return [];
  }
  const all = [];
  for (const f of files) {
    try {
      const items = JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8'));
      if (Array.isArray(items)) all.push(...items.filter((p) => p && p.name));
    } catch {
      // a file being written right now; skip it until the next refresh
    }
  }
  return all;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(await fs.readFile(PAGE));
    }
    if (url.pathname === '/api/products') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(await loadProducts()));
    }
    if (url.pathname.startsWith('/local/')) {
      // localImages paths are relative to the repo root, e.g. data/catalog/images/zara/1-1.jpg
      const rel = decodeURIComponent(url.pathname.slice('/local/'.length));
      const file = path.resolve(ROOT, rel);
      const type = TYPES[path.extname(file).toLowerCase()];
      if (!type || !file.startsWith(DIR + path.sep)) {
        res.writeHead(404);
        return res.end();
      }
      const body = await fs.readFile(file);
      res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=86400' });
      return res.end(body);
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500);
    res.end(e.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Catalog viewer: http://127.0.0.1:${PORT}  (reading ${path.relative(ROOT, DIR) || '.'})`);
});
