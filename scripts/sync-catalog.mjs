#!/usr/bin/env node
// End to end: scrape the stores, then import the result into Copy Their Style.
//
//   npm run catalog:sync                               # all brands, 10 per type, local app
//   npm run catalog:sync -- zara erigo --per-type 5 --photos 2
//   npm run catalog:sync -- --target prod              # production (asks nothing: be sure)
//
// Scrape options: --per-type, --limit, --images, --delay. Import options: --target, --photos,
// --dry-run. Brand names go to both. The import runs even if a brand failed to scrape: it
// imports whatever brand files are on disk for the brands asked for.

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRAPE_FLAGS = new Set(['--per-type', '--limit', '--images', '--images-per-product', '--delay']);
const IMPORT_FLAGS = new Set(['--target', '--photos', '--dry-run']);
const NO_VALUE = new Set(['--images', '--dry-run']);

export function splitArgs(argv) {
  const scrape = [];
  const load = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const takesValue = a.startsWith('--') && !NO_VALUE.has(a);
    const pair = takesValue ? [a, argv[++i]] : [a];
    if (SCRAPE_FLAGS.has(a)) scrape.push(...pair);
    else if (IMPORT_FLAGS.has(a)) load.push(...pair);
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else {
      scrape.push(a); // a brand
      load.push(a);
    }
  }
  return { scrape, load };
}

function run(script, args) {
  console.log(`\n> node scripts/${script} ${args.join(' ')}`.trimEnd());
  return spawnSync(process.execPath, [path.join(here, script), ...args], { stdio: 'inherit' }).status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { scrape, load } = splitArgs(process.argv.slice(2));
  const scraped = run('scrape-catalog.mjs', scrape);
  if (scraped !== 0) console.log('\nSome brands failed to scrape; importing the rest.');
  const imported = run('import-catalog.mjs', load);
  process.exit(scraped || imported);
}
