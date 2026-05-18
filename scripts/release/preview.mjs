#!/usr/bin/env node
// Stage 3 of `pnpm staging` — the pre-ship verification gate.
//
// Launches three preview channels in parallel from the same commit:
//   (a) Build apps/staging/website.html for HEAD + (if a release/* tag exists)
//       for the last shipped tag; render a side-by-side viewer and open it.
//   (b) Start `expo start` in a child process. When the phone's Expo Go is
//       signed into the same Expo account as the CLI, the project appears
//       under "Development servers" automatically — no QR code needed.
//   (c) If apps/mobile/eas.json has `channel: preview` configured on the
//       preview build profile, push an `eas update --channel preview`. The
//       installed preview APK refreshes in seconds.
//
// Then a single y/N prompt decides whether to proceed to Play submission.
//
// Usage:
//   node scripts/release/preview.mjs            # interactive prompt
//   node scripts/release/preview.mjs --yes      # skip the prompt (CI/scripted)
//   node scripts/release/preview.mjs --no-expo  # skip the Expo Go channel
//   node scripts/release/preview.mjs --no-ota   # skip the eas update channel
//
// Exit codes: 0 = ship (yes), 10 = abort (no), 1 = error.

import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MOBILE_DIR = join(REPO_ROOT, 'apps/mobile');
const STAGING_DIR = join(REPO_ROOT, 'apps/staging');
const EAS_JSON = join(MOBILE_DIR, 'eas.json');
const HTML_OUT = join(STAGING_DIR, 'website.html');
const PREVIEW_DIR = join(STAGING_DIR, 'preview');
const PREVIEW_HTML = join(STAGING_DIR, 'preview.html');

const log = (m) => console.log(`[preview] ${m}`);
const warn = (m) => console.log(`[preview] ⚠ ${m}`);

function parseArgs(argv) {
  const out = { yes: false, noExpo: false, noOta: false };
  for (const a of argv.slice(2)) {
    if (a === '--yes' || a === '-y') out.yes = true;
    else if (a === '--no-expo') out.noExpo = true;
    else if (a === '--no-ota') out.noOta = true;
  }
  return out;
}

function git(args, opts = {}) {
  return spawnSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', ...opts });
}

function lastReleaseTag() {
  const r = git(['tag', '--list', 'release/*', '--sort=-creatordate']);
  if (r.status !== 0) return null;
  const first = r.stdout.trim().split('\n')[0];
  return first || null;
}

function buildHtmlAtHead() {
  log('building apps/staging/website.html at HEAD …');
  const r = spawnSync('pnpm', ['-F', '@afa/staging', 'build'], { cwd: REPO_ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('staging build at HEAD failed');
  if (!existsSync(HTML_OUT)) throw new Error(`expected ${HTML_OUT}`);
  mkdirSync(PREVIEW_DIR, { recursive: true });
  const headCopy = join(PREVIEW_DIR, 'head.html');
  copyFileSync(HTML_OUT, headCopy);
  return headCopy;
}

function buildHtmlAtTag(tag) {
  log(`building apps/staging/website.html at ${tag} (this requires checkout) …`);
  const status = git(['status', '--porcelain']);
  if (status.stdout.trim() !== '') {
    warn('working tree dirty — skipping previous-tag build (no "before" image)');
    return null;
  }
  const headRef = git(['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim();
  const headSha = git(['rev-parse', 'HEAD']).stdout.trim();
  const ref = headRef === 'HEAD' ? headSha : headRef;

  const co1 = git(['checkout', tag], { stdio: 'inherit' });
  if (co1.status !== 0) {
    warn(`checkout ${tag} failed — skipping previous-tag build`);
    return null;
  }
  try {
    const r = spawnSync('pnpm', ['-F', '@afa/staging', 'build'], { cwd: REPO_ROOT, stdio: 'inherit' });
    if (r.status !== 0) {
      warn(`build at ${tag} failed — proceeding without "before" image`);
      return null;
    }
    if (!existsSync(HTML_OUT)) {
      warn(`no website.html after build at ${tag}`);
      return null;
    }
    mkdirSync(PREVIEW_DIR, { recursive: true });
    const tagCopy = join(PREVIEW_DIR, 'prev.html');
    copyFileSync(HTML_OUT, tagCopy);
    return tagCopy;
  } finally {
    git(['checkout', ref], { stdio: 'inherit' });
  }
}

function renderSideBySide(headPath, prevPath, headLabel, prevLabel) {
  const headHref = `./preview/${headPath.split('/').pop()}`;
  const prevHref = prevPath ? `./preview/${prevPath.split('/').pop()}` : null;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Release preview — before vs after</title>
  <style>
    body { margin: 0; font-family: -apple-system, sans-serif; background: #111; color: #eee; }
    header { padding: 12px 16px; background: #1a1a1a; border-bottom: 1px solid #333; }
    h1 { font-size: 14px; margin: 0; font-weight: 500; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: #333; height: calc(100vh - 48px); }
    .panel { background: #fff; position: relative; overflow: hidden; }
    .panel-label { position: absolute; top: 8px; left: 8px; background: rgba(0,0,0,0.7); color: #fff; padding: 4px 8px; border-radius: 4px; font-size: 11px; z-index: 10; font-family: -apple-system, monospace; }
    iframe { width: 100%; height: 100%; border: 0; }
    .placeholder { display: flex; align-items: center; justify-content: center; height: 100%; color: #888; font-size: 13px; }
  </style>
</head>
<body>
  <header><h1>Release preview — before (left) vs after (right). Single-frame side-by-side. Interact in either panel.</h1></header>
  <div class="grid">
    <div class="panel">
      <div class="panel-label">${prevLabel || 'before (none)'}</div>
      ${prevHref ? `<iframe src="${prevHref}"></iframe>` : '<div class="placeholder">No prior release/* tag — first release</div>'}
    </div>
    <div class="panel">
      <div class="panel-label">${headLabel}</div>
      <iframe src="${headHref}"></iframe>
    </div>
  </div>
</body>
</html>
`;
  writeFileSync(PREVIEW_HTML, html);
  return PREVIEW_HTML;
}

function openInBrowser(path) {
  if (process.platform === 'darwin') spawnSync('open', [path]);
  else if (process.platform === 'win32') spawnSync('cmd', ['/c', 'start', '', path]);
  else spawnSync('xdg-open', [path]);
}

function startExpoMetro() {
  log('starting expo (Expo Go preview)');
  const child = spawn('pnpm', ['-F', '@afa/mobile', 'exec', 'expo', 'start'], {
    cwd: REPO_ROOT,
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: false,
  });
  return child;
}

function printPreviewInstructions(versionName, headSha) {
  const url = 'https://expo.dev/accounts/forebuilder/projects/ultramarine';
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' 📱  PREVIEW CHANNELS — verify any of these, then answer below');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  console.log(' (a) Browser:    apps/staging/preview.html is open in your default browser');
  console.log('                 (left = previous release, right = HEAD)');
  console.log('');
  console.log(' (b) Expo Go:    On your phone, open Expo Go signed in as the same');
  console.log('                 account as your CLI. The project "ultramarine" will');
  console.log('                 appear under "Development servers" — tap it.');
  console.log('                 (Phone + laptop must be on the same Wi-Fi network)');
  console.log('');
  console.log(' (c) Preview APK: If you have the preview-channel APK installed on');
  console.log('                  your phone, force-close it and reopen — the OTA');
  console.log('                  pushed seconds ago will load the latest JS bundle.');
  console.log('                  No setup? See docs/release/runbook.md → Stage 3.');
  console.log('');
  console.log(` Expo dashboard:  ${url}`);
  console.log(`                  (builds, submissions, updates, fingerprints)`);
  console.log('');
  console.log(' Verify whichever subset you trust; one y/N decides the release.');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

function hasPreviewChannel() {
  try {
    const eas = JSON.parse(readFileSync(EAS_JSON, 'utf8'));
    return eas.build?.preview?.channel === 'preview';
  } catch {
    return false;
  }
}

function pushEasUpdate(versionName) {
  if (!hasPreviewChannel()) {
    warn('eas.json preview profile has no `channel: preview` — skipping `eas update`');
    warn('(one-time setup: add channel to eas.json, then `eas build --profile preview --platform android` and install on phone)');
    return null;
  }
  log('pushing `eas update --channel preview` …');
  const msg = versionName ? `staging gate v${versionName}` : 'staging gate';
  const r = spawnSync('eas', ['update', '--channel', 'preview', '--message', msg, '--non-interactive'], {
    cwd: MOBILE_DIR,
    stdio: 'inherit',
  });
  if (r.status !== 0) {
    warn('eas update failed — preview-channel APK on phone will not refresh');
    return false;
  }
  return true;
}

async function promptYesNo() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question('\nShip to Play (internal + closed testing)? (y/N) ')).trim().toLowerCase();
    return answer === 'y' || answer === 'yes';
  } finally {
    rl.close();
  }
}

async function main() {
  const args = parseArgs(process.argv);

  if (existsSync(PREVIEW_DIR)) {
    try {
      rmSync(PREVIEW_DIR, { recursive: true, force: true });
    } catch {
      /* best-effort */
    }
  }

  const headSha = git(['rev-parse', '--short', 'HEAD']).stdout.trim();
  const prevTag = lastReleaseTag();

  let app = {};
  try {
    app = JSON.parse(readFileSync(join(MOBILE_DIR, 'app.json'), 'utf8'));
  } catch {
    /* ignored */
  }
  const versionName = app.expo?.version || 'unknown';

  log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  log(`Stage 3/9 — preview at HEAD ${headSha} (v${versionName})`);
  if (prevTag) log(`           previous release tag: ${prevTag}`);
  else log(`           previous release tag: none (this is the first release)`);
  log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // Channel (a): HTML side-by-side
  const headHtml = buildHtmlAtHead();
  const prevHtml = prevTag ? buildHtmlAtTag(prevTag) : null;
  const previewPath = renderSideBySide(
    headHtml,
    prevHtml,
    `HEAD ${headSha} (v${versionName})`,
    prevTag,
  );
  openInBrowser(previewPath);
  log(`opened ${previewPath} in browser`);

  // Channel (b): Expo Go via Metro
  let expoChild = null;
  if (!args.noExpo) {
    expoChild = startExpoMetro();
  } else {
    log('Expo Go channel skipped (--no-expo)');
  }

  // Channel (c): eas update --channel preview
  if (!args.noOta) {
    pushEasUpdate(versionName);
  } else {
    log('OTA channel skipped (--no-ota)');
  }

  // Show the consolidated, easy-to-read instructions block once everything
  // is launched, so the user doesn't have to scrape Metro's noisy output.
  printPreviewInstructions(versionName, headSha);

  // Gate
  let shouldShip = false;
  try {
    if (args.yes) {
      log('--yes passed: proceeding without prompt');
      shouldShip = true;
    } else {
      shouldShip = await promptYesNo();
    }
  } finally {
    if (expoChild && !expoChild.killed) {
      log('stopping expo Metro server …');
      try {
        expoChild.kill('SIGTERM');
      } catch {
        /* ignored */
      }
    }
  }

  if (!shouldShip) {
    log('aborted — not shipping');
    process.exit(10);
  }
  log('ship confirmed');
  process.exit(0);
}

main().catch((e) => {
  console.error(`[preview] FAILED: ${e.stack || e.message}`);
  process.exit(1);
});
