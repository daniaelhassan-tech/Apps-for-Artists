#!/usr/bin/env node
// Builds the mobile app for web via `expo export`, then inlines the JS bundle
// into a single self-contained `website.html` at apps/staging/website.html.
//
// Output:
//   apps/staging/website.html   ← THE staging artifact. One file. Open it directly.
//   apps/staging/dist/          ← raw expo export output (intermediate; gitignored)

import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function require_node_fs() {
  return { readFileSync };
}

function mimeFor(filename) {
  const ext = extname(filename).toLowerCase();
  return (
    {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
    }[ext] ?? 'application/octet-stream'
  );
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const STAGING_DIR = resolve(__dirname, '..');
const MOBILE_DIR = resolve(STAGING_DIR, '../mobile');
const DIST_DIR = join(STAGING_DIR, 'dist');
const HTML_OUT = join(STAGING_DIR, 'website.html');

const log = (msg) => console.log(`[staging] ${msg}`);
const fail = (msg) => {
  console.error(`[staging] ${msg}`);
  process.exit(1);
};

function run(cmd, args, opts = {}) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('error', rejectRun);
    child.on('exit', (code) => {
      if (code === 0) resolveRun();
      else rejectRun(new Error(`${cmd} ${args.join(' ')} exited ${code}`));
    });
  });
}

async function exportWebBundle() {
  if (existsSync(DIST_DIR)) await rm(DIST_DIR, { recursive: true, force: true });
  await mkdir(DIST_DIR, { recursive: true });
  log('exporting web bundle via expo …');
  await run('pnpm', ['exec', 'expo', 'export', '--platform', 'web', '--output-dir', DIST_DIR], {
    cwd: MOBILE_DIR,
  });
}

async function inlineToWebsiteHtml() {
  const indexPath = join(DIST_DIR, 'index.html');
  if (!existsSync(indexPath)) fail(`expected ${indexPath}, not found`);
  let html = await readFile(indexPath, 'utf8');

  // Find the <script src="/_expo/static/js/web/index-HASH.js" defer></script>
  // and inline it.
  const scriptTagRe = /<script\s+src="([^"]+)"\s+defer\s*><\/script>/;
  const match = html.match(scriptTagRe);
  if (!match) fail('could not find the expo-generated <script src=…> tag in dist/index.html');

  const scriptHref = match[1].replace(/^\//, '');
  const scriptPath = join(DIST_DIR, scriptHref);
  if (!existsSync(scriptPath)) fail(`expected JS bundle at ${scriptPath}`);

  let js = await readFile(scriptPath, 'utf8');

  // Inline PNG/JPEG/SVG/GIF/WEBP assets referenced by URL paths inside the
  // bundle as data URIs. Without this, website.html is not self-contained:
  // the bundle has paths like "/assets/__modes/.../foo.png" that 404 when
  // the html is opened directly or served from a host that doesn't ship
  // the dist/assets/ folder alongside.
  const assetUrlRe = /(["'`])(\/?assets\/[^"'` ]+\.(?:png|jpe?g|gif|svg|webp))\1/gi;
  const inlinedAssets = new Set();
  js = js.replace(assetUrlRe, (full, quote, urlPath) => {
    const rel = urlPath.replace(/^\//, '');
    const onDisk = join(DIST_DIR, rel);
    if (!existsSync(onDisk)) return full; // leave untouched if not found
    const buf = require_node_fs().readFileSync(onDisk);
    const mime = mimeFor(rel);
    const dataUri = `data:${mime};base64,${buf.toString('base64')}`;
    inlinedAssets.add(rel);
    return `${quote}${dataUri}${quote}`;
  });
  const sizeMb = (Buffer.byteLength(js, 'utf8') / 1024 / 1024).toFixed(2);
  log(`inlining ${scriptHref} (${sizeMb} MB; +${inlinedAssets.size} assets as data URIs)`);

  // Drop the favicon <link> too (we're not shipping the favicon alongside).
  html = html.replace(/<link rel="icon"[^>]*>/g, '');

  // Replace the external script tag with an inline <script> block. End-tag
  // safety: split any "</script" inside the bundle so the parser can't
  // terminate the wrapping script prematurely.
  //
  // CRITICAL: use a function replacement, not a string. String.prototype.replace
  // with a string treats `$$` as `$`, `$&` as the matched text, etc., which
  // silently mangles a JS bundle that contains `$$` (e.g. Metro's
  // `$$require_external`). The function form passes the replacement through
  // verbatim with no metacharacter processing.
  const safeJs = js.replace(/<\/script/gi, (m) => `<\\/${m.slice(2)}`);
  const inlineScript = `<script>\n${safeJs}\n</script>`;
  html = html.replace(scriptTagRe, () => inlineScript);

  await writeFile(HTML_OUT, html, 'utf8');
  const outSizeMb = ((await readFile(HTML_OUT)).byteLength / 1024 / 1024).toFixed(2);
  log(`wrote ${HTML_OUT} (${outSizeMb} MB)`);
}

async function main() {
  const t0 = Date.now();
  await exportWebBundle();
  await inlineToWebsiteHtml();
  log(`build complete in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
