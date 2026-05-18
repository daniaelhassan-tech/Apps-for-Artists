#!/usr/bin/env node
// "build the app and ship it" — orchestrates the full release cycle for
// staging: EAS cloud build → submit to Play internal track → promote to
// Play closed-testing (alpha) track → push release notes to both tracks.
//
// Usage:
//   pnpm staging
//
// Prerequisites:
//   • $GOOGLE_SERVICE_ACCOUNT_KEY_PATH points to a Play Console API
//     service account JSON with Release Manager on this app.
//   • `eas` CLI authenticated (`eas whoami` works).
//   • `gh` CLI authenticated (used for release-notes generation).
//
// Release notes:
//   • If RELEASE_NOTES.md exists at the repo root, its contents are used.
//   • Otherwise, drafted from PR titles merged to main since the prior
//     build, filtered to feature/fix categories.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPTS_DIR = join(REPO_ROOT, 'scripts');
const MOBILE_DIR = join(REPO_ROOT, 'apps/mobile');
const EAS_JSON = join(MOBILE_DIR, 'eas.json');
const APP_JSON = join(MOBILE_DIR, 'app.json');

const log = (msg) => console.log(`[staging] ${msg}`);
const fail = (msg) => {
  console.error(`[staging] ${msg}`);
  process.exit(1);
};

function preflight() {
  if (!existsSync(EAS_JSON)) fail(`${EAS_JSON} missing`);
  if (!existsSync(APP_JSON)) fail(`${APP_JSON} missing`);
  const app = JSON.parse(readFileSync(APP_JSON, 'utf8'));
  const expo = app.expo ?? {};
  if (expo.slug !== 'ultramarine') fail(`app.json slug must be "ultramarine", got "${expo.slug}"`);
  if (expo.owner !== 'forebuilder') fail(`app.json owner must be "forebuilder", got "${expo.owner}"`);
  if (!expo.android?.package) fail('app.json android.package missing');

  if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH) {
    fail(
      'GOOGLE_SERVICE_ACCOUNT_KEY_PATH env var is not set.\n' +
        'Add this to your ~/.zshrc (or set inline before running):\n' +
        '  export GOOGLE_SERVICE_ACCOUNT_KEY_PATH=~/.config/eas/play-ultramarine.json\n' +
        'The file is the Google Play API service account JSON.',
    );
  }
  const keyPath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH.replace(/^~/, process.env.HOME);
  if (!existsSync(keyPath)) fail(`Service account key not found at ${keyPath}`);

  const status = spawnSync('git', ['status', '--porcelain'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (status.stdout.trim() !== '') log('warning: working tree is dirty — staging build will use current state');

  spawnSync('git', ['fetch', 'origin', 'main'], { cwd: REPO_ROOT, stdio: 'ignore' });
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout.trim();
  const main = spawnSync('git', ['rev-parse', 'origin/main'], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout.trim();
  if (main && head !== main) log(`warning: building from HEAD (${head.slice(0, 7)}), not origin/main (${main.slice(0, 7)})`);

  const ghCheck = spawnSync('gh', ['auth', 'status'], { encoding: 'utf8' });
  if (ghCheck.status !== 0) fail('`gh` CLI not authenticated. Run `gh auth login` and re-run.');

  return { app };
}

function checkEasAuth() {
  const whoami = spawnSync('eas', ['whoami'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (whoami.status !== 0) fail('eas not authenticated. Run `eas login` and re-run.');
  const user = whoami.stdout.trim().split('\n')[0];
  log(`eas logged in as ${user}`);
}

function triggerBuild() {
  log('triggering eas build --platform android --profile production …');
  log('(cloud build typically takes 10–20 minutes; AAB output for Play Store)');
  const build = spawnSync(
    'eas',
    ['build', '--platform', 'android', '--profile', 'production', '--non-interactive'],
    { cwd: MOBILE_DIR, stdio: 'inherit' },
  );
  if (build.status !== 0) fail('eas build failed');
}

function listRecentFinishedBuilds(limit = 2) {
  // eas build:list --json returns most-recent first.
  const res = spawnSync(
    'eas',
    ['build:list', '--platform', 'android', '--limit', String(limit), '--status', 'finished', '--json', '--non-interactive'],
    { cwd: MOBILE_DIR, encoding: 'utf8' },
  );
  if (res.status !== 0) fail(`eas build:list failed: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

function extractVersionCode(build) {
  return String(build.appBuildVersion ?? build.appVersionCode ?? build.versionCode ?? '');
}

function triggerSubmit() {
  log('submitting latest AAB to Play internal track…');
  const submit = spawnSync(
    'eas',
    [
      'submit',
      '--platform', 'android',
      '--profile', 'production',
      '--latest',
      '--non-interactive',
      '--key', process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH,
    ],
    { cwd: MOBILE_DIR, stdio: 'inherit' },
  );
  if (submit.status !== 0) fail('eas submit failed (see output above)');
}

function generateReleaseNotes(versionName, vc, sinceTimestamp) {
  log('generating release notes from recent PRs to main…');
  const args = [
    join(SCRIPTS_DIR, 'generate-release-notes.mjs'),
    '--version-name', versionName,
    '--version-code', vc,
  ];
  if (sinceTimestamp) {
    args.push('--since', sinceTimestamp);
  }
  const res = spawnSync('node', args, { cwd: REPO_ROOT, encoding: 'utf8' });
  if (res.status !== 0) fail(`generate-release-notes.mjs failed: ${res.stderr}`);
  const dir = mkdtempSync(join(tmpdir(), 'play-notes-'));
  const path = join(dir, `notes-vc${vc}.txt`);
  writeFileSync(path, res.stdout);
  log(`release notes (${res.stdout.length} chars) → ${path}`);
  log('--- notes preview ---');
  console.log(res.stdout);
  log('--- end notes ---');
  return path;
}

function pushNotesToTrack(track, vc, notesPath) {
  log(`pushing release notes to "${track}" track (vc=${vc})…`);
  const res = spawnSync(
    'node',
    [
      join(SCRIPTS_DIR, 'update-play-release-notes.mjs'),
      '--track', track,
      '--version-code', vc,
      '--notes-file', notesPath,
    ],
    { cwd: REPO_ROOT, stdio: 'inherit', env: process.env },
  );
  if (res.status !== 0) fail(`pushing notes to "${track}" failed`);
}

function promoteToTrack(toTrack, vc, versionName, notesPath) {
  log(`promoting vc=${vc} to "${toTrack}" track…`);
  const res = spawnSync(
    'node',
    [
      join(SCRIPTS_DIR, 'promote-to-track.mjs'),
      '--to-track', toTrack,
      '--version-code', vc,
      '--name', versionName,
      '--notes-file', notesPath,
    ],
    { cwd: REPO_ROOT, stdio: 'inherit', env: process.env },
  );
  if (res.status !== 0) fail(`promote to "${toTrack}" failed`);
}

function main() {
  const { app } = preflight();
  const versionName = app.expo.version || '0.0.0';

  checkEasAuth();
  triggerBuild();
  const recent = listRecentFinishedBuilds(2);
  if (!recent.length) fail('no finished builds found after build step');
  const vc = extractVersionCode(recent[0]);
  if (!vc) fail(`could not extract versionCode from build metadata: ${JSON.stringify(recent[0])}`);
  const prevBuildCreatedAt = recent[1]?.createdAt;
  log(`new build: versionName=${versionName} versionCode=${vc}` + (prevBuildCreatedAt ? ` (PR cutoff: ${prevBuildCreatedAt})` : ''));

  triggerSubmit();
  const notesPath = generateReleaseNotes(versionName, vc, prevBuildCreatedAt);
  pushNotesToTrack('internal', vc, notesPath);
  promoteToTrack('alpha', vc, versionName, notesPath);

  log('');
  log(`done. v${versionName} (build ${vc}) is live on:`);
  log(`  • Play "internal testing" track (for you to install without paying)`);
  log(`  • Play "closed testing" track (12-tester / 14-day clock toward prod)`);
  log('Release notes pushed to both tracks.');
}

main();
