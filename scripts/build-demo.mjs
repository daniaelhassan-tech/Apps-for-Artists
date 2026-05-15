#!/usr/bin/env node
// "build a demo off main" — produces apps/staging/website.html (browser
// preview) AND starts an Expo Go dev server (`expo start --tunnel`) so the
// live JS bundle shows up in the logged-in Expo Go app on the phone.
//
// Re-invoking this script kills any prior demo dev server before starting a
// new one — PID is tracked in apps/staging/.demo-pid.
//
// Usage:
//   pnpm demo

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE_DIR = join(REPO_ROOT, 'apps/mobile');
const STAGING_DIR = join(REPO_ROOT, 'apps/staging');
const COLOR_MATCH_ENGINE = join(REPO_ROOT, 'packages/game-shell/src/color-match/index.ts');
const COLOR_MATCH_MODE = join(REPO_ROOT, 'modes/color-match/src/ColorMatchScreen.tsx');
const HTML_OUT = join(STAGING_DIR, 'website.html');
const PID_FILE = join(STAGING_DIR, '.demo-pid');

const log = (msg) => console.log(`[demo] ${msg}`);
const fail = (msg) => {
  console.error(`[demo] ${msg}`);
  process.exit(1);
};

function gitStatusClean() {
  const r = spawnSync('git', ['status', '--porcelain'], { cwd: REPO_ROOT, encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() === '';
}

function gitCurrentSha() {
  return spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout.trim();
}

function gitOriginMainSha() {
  spawnSync('git', ['fetch', 'origin', 'main'], { cwd: REPO_ROOT, stdio: 'ignore' });
  return spawnSync('git', ['rev-parse', 'origin/main'], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout.trim();
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function safeUnlink(path) {
  try {
    unlinkSync(path);
  } catch (e) {
    if (e.code !== 'ENOENT') log(`unlink ${path} failed: ${e.message}`);
  }
}

async function killPriorDevServer() {
  if (!existsSync(PID_FILE)) return;
  let raw = '';
  try {
    raw = readFileSync(PID_FILE, 'utf8').trim();
  } catch {
    safeUnlink(PID_FILE);
    return;
  }
  const pid = Number.parseInt(raw, 10);
  if (!Number.isFinite(pid) || !isProcessAlive(pid)) {
    safeUnlink(PID_FILE);
    return;
  }
  log(`killing prior demo dev server (pid ${pid}) …`);
  try {
    process.kill(pid, 'SIGTERM');
  } catch (e) {
    log(`SIGTERM failed: ${e.message}`);
  }
  for (let i = 0; i < 50; i++) {
    if (!isProcessAlive(pid)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (isProcessAlive(pid)) {
    log(`pid ${pid} still alive after 5s, sending SIGKILL`);
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* ignore */
    }
  }
  safeUnlink(PID_FILE);
}

function runStagingBuild() {
  log('building apps/staging/website.html …');
  const r = spawnSync('pnpm', ['-F', '@afa/staging', 'build'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });
  if (r.status !== 0) fail('staging build failed');
  if (!existsSync(HTML_OUT)) fail(`expected ${HTML_OUT}, not found`);
}

function openHtml() {
  if (process.platform === 'darwin') {
    spawnSync('open', [HTML_OUT]);
    log(`opened ${HTML_OUT}`);
  } else {
    log(`html ready at ${HTML_OUT} (open it manually on your platform)`);
  }
}

function startExpo() {
  // Plain `expo start` (LAN). When logged into the same Expo account on
  // both CLI and the Expo Go phone app, the dev server appears in Expo
  // Go's "Development servers" list automatically — no QR scan needed.
  // Tunnel mode (--tunnel) requires @expo/ngrok and only matters when the
  // phone and laptop are on different networks; we skip it by default.
  log('starting expo (Expo Go preview, via Expo account login) …');
  const child = spawn('pnpm', ['-F', '@afa/mobile', 'exec', 'expo', 'start'], {
    cwd: REPO_ROOT,
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: false,
  });
  writeFileSync(PID_FILE, String(child.pid));
  log(`expo pid ${child.pid} — written to ${PID_FILE}`);

  const cleanup = () => {
    if (existsSync(PID_FILE)) unlinkSync(PID_FILE);
  };
  child.on('exit', cleanup);
  process.on('SIGINT', () => {
    child.kill('SIGTERM');
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    child.kill('SIGTERM');
    cleanup();
    process.exit(0);
  });
}

function printVerificationChecklist() {
  console.log('');
  console.log('============================================================');
  console.log('  Demo running. Walk this checklist in the browser tab:');
  console.log('============================================================');
  console.log('  1. Boot — no crash, no red error screen, no console errors');
  console.log('  2. Pigment selection — tap swatch, active state changes');
  console.log('  3. Single-pigment painting — drag deposits paint');
  console.log('  4. Wet-on-wet mixing — second pigment overlays + mixes');
  console.log('  5. Recipe tracker — updates live during deposit');
  console.log('  6. Knife tool — pushes paint without depositing');
  console.log('  7. Brush tool — deposits resume after knife');
  console.log('  8. Clear — wipes canvas + resets recipe');
  console.log('  9. Persistence — strokes survive ring-buffer wrap');
  console.log(' 10. Mixing accuracy — fully-mixed region matches the recipe-predicted color');
  console.log(' 11. Performance — smooth FPS during continuous painting');
  console.log('');
  console.log('  Phone (best-effort): open Expo Go (logged in as forebuilder),');
  console.log('  tap "ultramarine" under Development servers.');
  console.log('');
  console.log('  Ctrl-C to stop. Re-running `pnpm demo` will supplant this server.');
  console.log('============================================================');
  console.log('');
}

async function main() {
  if (!existsSync(COLOR_MATCH_ENGINE)) fail(`${COLOR_MATCH_ENGINE} missing — engine not in @afa/game-shell`);
  if (!existsSync(COLOR_MATCH_MODE)) fail(`${COLOR_MATCH_MODE} missing — color-match mode not present`);
  if (!gitStatusClean()) log('warning: working tree is dirty — building from current state, not clean main');
  const head = gitCurrentSha();
  const originMain = gitOriginMainSha();
  if (originMain && head !== originMain) log(`warning: HEAD (${head.slice(0, 7)}) != origin/main (${originMain.slice(0, 7)})`);

  await killPriorDevServer();
  runStagingBuild();
  openHtml();
  startExpo();
  printVerificationChecklist();
}

main().catch((e) => fail(e.stack ?? e.message ?? String(e)));
