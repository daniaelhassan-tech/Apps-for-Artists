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

  // Inject the phone-frame chrome — staging HTML is a clickable mockup, not
  // the real native render. On viewports < 480px we drop the chrome and let
  // the app fill the screen (a real mobile device opening this HTML directly
  // gets the native-fit experience).
  const phoneFrameStyle = `
    <style id="phone-frame">
      /* Pixel 10 Pro CSS viewport: 412 × 915. */
      :root {
        --phone-w: 412px;
        --phone-h: 915px;
        --bezel: 14px;
        --bezel-radius: 48px;
      }
      html, body {
        background: linear-gradient(180deg, #2a2a2a 0%, #181818 100%);
      }
      body {
        display: flex !important;
        align-items: center;
        justify-content: center;
        padding: 24px 12px;
        box-sizing: border-box;
      }
      /* Phone-frame WRAPPER is a separate div we inject around #root in the
         body markup. #root itself stays at its expo-reset behavior (flex: 1,
         height: 100%) so React Native Web's flex layout isn't disturbed —
         the wrapper handles all the chrome. */
      .phone-frame {
        width: var(--phone-w);
        height: var(--phone-h);
        max-width: 100%;
        max-height: 100%;
        background: #FAF7F2;
        border: var(--bezel) solid #0E0E0E;
        border-radius: var(--bezel-radius);
        box-shadow:
          0 0 0 1px #2a2a2a,
          0 0 0 3px #444,
          0 30px 80px rgba(0, 0, 0, 0.55),
          0 8px 30px rgba(0, 0, 0, 0.35),
          inset 0 0 0 1px rgba(255, 255, 255, 0.05);
        position: relative;
        overflow: hidden;
        isolation: isolate;
        display: flex;
        flex-direction: column;
      }
      /* The app sits inside the frame. flex:1 + min-height:0 lets nested
         ScrollViews actually scroll (without min-height:0 the content's
         intrinsic min-height prevents flex from constraining the box). */
      .phone-frame #root {
        flex: 1 1 0;
        min-height: 0;
        margin-top: 28px;
      }
      /* Front camera punch-hole, top center. */
      .phone-frame::before {
        content: '';
        position: absolute;
        top: 10px;
        left: 50%;
        transform: translateX(-50%);
        width: 12px;
        height: 12px;
        background: #0a0a0a;
        border-radius: 50%;
        z-index: 9999;
        pointer-events: none;
        box-shadow: 0 0 0 1px #1a1a1a;
      }
      /* Status-bar mock — pseudo-element overlay. */
      .phone-frame::after {
        content: '9:41                                              ● ● ●';
        position: absolute;
        top: 8px;
        left: 0;
        right: 0;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 11px;
        font-weight: 600;
        color: #1F1B17;
        text-align: center;
        letter-spacing: 0.3px;
        z-index: 9998;
        padding: 0 28px;
        pointer-events: none;
        white-space: pre;
      }
      /* On small viewports (real phones), drop the frame entirely. */
      @media (max-width: 480px) {
        html, body { background: #FAF7F2; }
        body { padding: 0; }
        .phone-frame {
          width: 100%;
          height: 100%;
          border: none;
          border-radius: 0;
          box-shadow: none;
        }
        .phone-frame #root { margin-top: 0; }
        .phone-frame::before, .phone-frame::after { display: none; }
      }
    </style>
  `;
  html = html.replace('</head>', `${phoneFrameStyle}</head>`);

  // Staging-only: nuke any persisted state at load. The prototype iterates
  // schema shapes faster than the persistence layer's CURRENT_VERSION can
  // keep up; rather than chase migrations, the staging artifact always
  // starts fresh. Real builds keep persistence intact.
  const nukePersistedScript = `
    <script id="staging-reset">
      (function () {
        try {
          if (typeof localStorage !== 'undefined') {
            for (var i = localStorage.length - 1; i >= 0; i--) {
              var k = localStorage.key(i);
              if (k != null && k.indexOf('gameshell') === 0) localStorage.removeItem(k);
            }
          }
        } catch (e) { /* file:// can block storage access — that's fine */ }
      })();
    </script>
  `;
  html = html.replace('<body>', `<body>${nukePersistedScript}`);

  // Wrap <div id="root"> in a phone-frame chrome div, so #root keeps its
  // expo-reset flex behavior and our chrome lives on the wrapper.
  html = html.replace(
    /<div id="root"><\/div>/,
    '<div class="phone-frame"><div id="root"></div></div>',
  );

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
