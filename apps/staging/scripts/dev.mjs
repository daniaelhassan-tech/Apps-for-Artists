#!/usr/bin/env node
// Live staging: builds website.html, watches every workspace package + the
// mobile app for source changes, and rebuilds. A tiny HTTP server serves
// website.html with a polling auto-reload so the browser refreshes itself
// after each rebuild.
//
// Usage: pnpm -F @afa/staging dev

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, watch } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STAGING_DIR = resolve(__dirname, '..');
const REPO_ROOT = resolve(STAGING_DIR, '../..');
const HTML_OUT = join(STAGING_DIR, 'website.html');
const BUILD_SCRIPT = join(__dirname, 'build.mjs');

const PORT = Number(process.env.STAGING_PORT ?? 4173);
const WATCH_DIRS = [
  join(REPO_ROOT, 'apps/mobile/App.tsx'),
  join(REPO_ROOT, 'apps/mobile/app'),
  join(REPO_ROOT, 'apps/staging/scripts/tune-overlay.mjs'),
  join(REPO_ROOT, 'packages/fluid-engine/src'),
  join(REPO_ROOT, 'packages/color-engine/src'),
  join(REPO_ROOT, 'packages/paint-data/src'),
  join(REPO_ROOT, 'packages/game-shell/src'),
  join(REPO_ROOT, 'modes'),
];

const log = (msg) => console.log(`[staging] ${msg}`);

// ── Build orchestration ────────────────────────────────────────────────────
let building = false;
let queued = false;
let lastBuildMs = 0;

function build() {
  if (building) {
    queued = true;
    return;
  }
  building = true;
  const t0 = Date.now();
  const child = spawn(process.execPath, [BUILD_SCRIPT], { stdio: 'inherit' });
  child.on('exit', (code) => {
    building = false;
    if (code === 0) {
      lastBuildMs = Date.now();
      log(`rebuild ok (${((Date.now() - t0) / 1000).toFixed(1)}s) — browser will refresh`);
    } else {
      log(`rebuild FAILED (exit ${code}); leaving previous website.html in place`);
    }
    if (queued) {
      queued = false;
      build();
    }
  });
}

// ── Filesystem watcher ─────────────────────────────────────────────────────
let debounceTimer = null;
function scheduleBuild(reason) {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    log(`change detected: ${reason} → rebuilding`);
    build();
  }, 250);
}

function watchPath(p) {
  if (!existsSync(p)) {
    log(`(skip watch — not found: ${p})`);
    return;
  }
  // recursive watch is supported on macOS + Windows; Linux ignores it but
  // we'll still pick up top-level changes. Good enough for a staging dev loop.
  watch(p, { recursive: true }, (_evt, filename) => {
    if (!filename) return;
    if (filename.endsWith('.swp') || filename.endsWith('~')) return;
    scheduleBuild(`${p.replace(REPO_ROOT + '/', '')}/${filename}`);
  });
}

// ── HTTP server with poll-based auto-reload ────────────────────────────────
// Injects a tiny client snippet that polls /__staging/ping every second and
// reloads when the build timestamp moves. Zero new dependencies, works in
// every browser.
const INJECT = `
<script>
  (function() {
    var last = null;
    setInterval(async function() {
      try {
        var r = await fetch('/__staging/ping', { cache: 'no-store' });
        var t = await r.text();
        if (last && t !== last) location.reload();
        last = t;
      } catch (e) {}
    }, 1000);
  })();
</script>
`;

// The tuning overlay (?tune=1) is now baked into website.html by
// build.mjs (via apps/staging/scripts/tune-overlay.mjs) so the static
// file works at file:///...?tune=1 too. dev.mjs only adds the
// auto-reload poller on top of whatever build.mjs produced.

const server = createServer(async (req, res) => {
  if (req.url === '/__staging/ping') {
    res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
    res.end(String(lastBuildMs));
    return;
  }
  if (!existsSync(HTML_OUT)) {
    res.writeHead(503, { 'content-type': 'text/plain' });
    res.end('website.html not built yet — wait for first build to finish');
    return;
  }
  const html = await readFile(HTML_OUT, 'utf8');
  // TUNE_INJECT is baked into website.html by build.mjs already.
  // dev.mjs only adds the auto-reload poller on top.
  const withReload = html.replace(/<\/body>/i, `${INJECT}</body>`);
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(withReload);
});

server.listen(PORT, () => {
  log(`serving website.html at http://localhost:${PORT}/`);
  log(`watching: ${WATCH_DIRS.map((p) => p.replace(REPO_ROOT + '/', '')).join(', ')}`);
  WATCH_DIRS.forEach(watchPath);
  build(); // initial build
});
