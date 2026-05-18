#!/usr/bin/env node
// CI smoke test: after `pnpm -F @afa/staging build`, verify the produced
// apps/staging/website.html is plausibly correct. No headless browser needed —
// we check structural invariants that catch the most common regressions:
//
//   • file exists, non-trivial size
//   • inline <script> block present (the staging build inlines the bundle)
//   • bundle contains React + the mode registry strings
//   • no leftover external script tag (would 404 when opened directly)
//   • no leftover external asset URLs (uninlined PNGs cause silent breakage)

import { readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HTML = join(REPO_ROOT, 'apps/staging/website.html');

const errors = [];
const check = (cond, msg) => {
  if (!cond) errors.push(msg);
  console.log(`  ${cond ? '✓' : '✖'} ${msg}`);
};

function main() {
  if (!existsSync(HTML)) {
    console.error(`[smoke] ${HTML} not found — did you run \`pnpm -F @afa/staging build\`?`);
    process.exit(1);
  }
  const stat = statSync(HTML);
  console.log(`[smoke] ${HTML}: ${(stat.size / 1024 / 1024).toFixed(2)} MB`);
  const html = readFileSync(HTML, 'utf8');

  check(stat.size > 500 * 1024, 'file is at least 500 KB (sanity)');
  check(stat.size < 30 * 1024 * 1024, 'file is under 30 MB (no asset blow-up)');
  check(/<script\b[^>]*>[\s\S]{1000,}<\/script>/.test(html), 'inline <script> block with non-trivial body present');
  check(!/<script\s+src="[^"]*\.js"/.test(html), 'no leftover external <script src="….js"> tag');
  check(!/["'`]\/?assets\/[^"'` ]+\.(png|jpg|jpeg|gif|svg|webp)["'`]/i.test(html), 'no un-inlined asset URLs (everything inlined as data URI)');
  check(/ColorMatchScreen|color-match|game-shell|ModeHost/.test(html), 'bundle references mode-shell / color-match identifiers');

  if (errors.length) {
    console.error(`\n[smoke] FAILED: ${errors.length} check(s) did not pass`);
    process.exit(1);
  }
  console.log('\n[smoke] OK');
}

main();
