#!/usr/bin/env node
// "build the app to staging" — triggers an EAS cloud build of an Android APK
// (production profile, app-bundle / AAB output) against the existing
// forebuilder/ultramarine EAS project. The resulting APK is what gets
// uploaded to the Play Store internal testing track for staging review.
//
// Usage:
//   pnpm staging

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE_DIR = join(REPO_ROOT, 'apps/mobile');
const EAS_JSON = join(MOBILE_DIR, 'eas.json');
const APP_JSON = join(MOBILE_DIR, 'app.json');

const log = (msg) => console.log(`[staging] ${msg}`);
const fail = (msg) => {
  console.error(`[staging] ${msg}`);
  process.exit(1);
};

function preflight() {
  if (!existsSync(EAS_JSON)) fail(`${EAS_JSON} missing — has Step 0e landed?`);
  if (!existsSync(APP_JSON)) fail(`${APP_JSON} missing`);
  const app = JSON.parse(readFileSync(APP_JSON, 'utf8'));
  const expo = app.expo ?? {};
  if (expo.slug !== 'ultramarine') fail(`app.json slug must be "ultramarine", got "${expo.slug}"`);
  if (expo.owner !== 'forebuilder') fail(`app.json owner must be "forebuilder", got "${expo.owner}"`);
  if (!expo.android?.package) fail(`app.json android.package missing`);

  const status = spawnSync('git', ['status', '--porcelain'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (status.stdout.trim() !== '') log('warning: working tree is dirty — staging build will use current state');

  spawnSync('git', ['fetch', 'origin', 'main'], { cwd: REPO_ROOT, stdio: 'ignore' });
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout.trim();
  const main = spawnSync('git', ['rev-parse', 'origin/main'], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout.trim();
  if (main && head !== main) log(`warning: building from HEAD (${head.slice(0, 7)}), not origin/main (${main.slice(0, 7)})`);
}

function checkEasAuth() {
  const whoami = spawnSync('pnpm', ['-F', '@afa/mobile', 'exec', 'eas', 'whoami'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  if (whoami.status !== 0) {
    fail(
      'eas not authenticated. Run:\n  cd apps/mobile && pnpm exec eas login\nthen re-run pnpm staging.',
    );
  }
  const user = whoami.stdout.trim();
  log(`logged in as ${user}`);
  if (user !== 'forebuilder') log(`warning: expected forebuilder, got ${user}`);
}

function triggerBuild() {
  log('triggering eas build --platform android --profile production …');
  log('(cloud build typically takes 10–20 minutes; AAB output for Play Store)');
  const build = spawnSync(
    'pnpm',
    [
      'exec',
      'eas',
      'build',
      '--platform',
      'android',
      '--profile',
      'production',
      '--non-interactive',
    ],
    { cwd: MOBILE_DIR, stdio: 'inherit' },
  );
  if (build.status !== 0) fail('eas build failed');
}

function main() {
  preflight();
  checkEasAuth();
  triggerBuild();
  log('build submitted. Install URL + QR are above; APK is the candidate for Play Store internal-track upload.');
}

main();
