#!/usr/bin/env node
// `pnpm staging` orchestrator — the 9-stage Play release pipeline.
//
//   1. bump        — bump apps/mobile/app.json expo.version (default: patch)
//   2. notes       — generate user-facing release notes → RELEASE_NOTES.md
//   3. preview     — open HTML side-by-side + Expo Go + eas update; y/N gate
//   4. build       — eas build --platform android --profile production
//   5. submit      — eas submit to Play internal track
//   6. promote     — promote same versionCode to closed-testing (alpha)
//   7. notes-push  — push release notes to internal + alpha tracks
//   8. tag         — git tag release/<versionName>
//   9. screenshot  — save apps/staging/website.html for next release's diff
//
// Per-stage entry points: `pnpm staging:bump`, `pnpm staging:notes`, etc.
// Resume after failure: `pnpm staging:resume`.
// Inspect post-ship Play state: `pnpm staging:status -- --version-code <vc>`.
//
// Prerequisites:
//   • `eas` CLI logged into an account with access to forebuilder/ultramarine
//   • `gh` CLI authenticated
//   • $GOOGLE_SERVICE_ACCOUNT_KEY_PATH → Play API service account JSON

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STAGES,
  loadState,
  saveState,
  clearState,
  newState,
  markDone,
  resumePoint,
} from './release/state.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPTS_DIR = join(REPO_ROOT, 'scripts');
const RELEASE_DIR = join(SCRIPTS_DIR, 'release');
const MOBILE_DIR = join(REPO_ROOT, 'apps/mobile');
const STAGING_DIR = join(REPO_ROOT, 'apps/staging');
const APP_JSON = join(MOBILE_DIR, 'app.json');
const EAS_JSON = join(MOBILE_DIR, 'eas.json');
const RELEASE_NOTES = join(REPO_ROOT, 'RELEASE_NOTES.md');
const SHOTS_DIR = join(REPO_ROOT, 'docs/release/screenshots');

const ARGV = process.argv.slice(2);
const FLAGS = {
  minor: ARGV.includes('--minor'),
  major: ARGV.includes('--major'),
  yes: ARGV.includes('--yes') || ARGV.includes('-y'),
  fresh: ARGV.includes('--fresh'), // clear any existing checkpoint and start over
  help: ARGV.includes('--help') || ARGV.includes('-h'),
};
const POSITIONALS = ARGV.filter((a) => !a.startsWith('-'));
const SUBCOMMAND = POSITIONALS[0] || null;

const log = (m) => console.log(`▶ ${m}`);
const fail = (m) => {
  console.error(`✖ ${m}`);
  process.exit(1);
};

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function runNode(script, args = [], extraEnv = {}) {
  const r = spawnSync('node', [script, ...args], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  return r.status ?? 1;
}

function runCmd(cmd, args, cwd = REPO_ROOT) {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', env: process.env });
  return r.status ?? 1;
}

function captureCmd(cmd, args, cwd = REPO_ROOT) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} → ${r.status} ${r.stderr}`);
  return r.stdout;
}

function preamble() {
  // Cosmetic note: EAS may warn that we're logged in as a user different from
  // the org owner. The projectId in app.json resolves to @forebuilder/ultramarine,
  // so routing is correct — the warning is just noise.
  let whoami = '';
  try {
    whoami = captureCmd('eas', ['whoami']).split('\n')[0].trim();
  } catch {
    whoami = '(eas whoami failed — install/login the eas CLI)';
  }
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' pnpm staging — Apps for Artists release pipeline');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(` eas user:  ${whoami}`);
  console.log(' app owner: forebuilder (per apps/mobile/app.json)');
  if (whoami && whoami !== 'forebuilder') {
    console.log(' note: building as a member of forebuilder org — projectId routes correctly');
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
}

// Stages that hit the Play Console API (need GOOGLE_SERVICE_ACCOUNT_KEY_PATH)
const PLAY_STAGES = new Set(['submit', 'promote', 'notes-push']);
// Stages that need the `gh` CLI (need auth)
const GH_STAGES = new Set(['notes']);

function preflight({ requirePlay = true, requireGh = true } = {}) {
  if (!existsSync(EAS_JSON)) fail(`${EAS_JSON} missing`);
  if (!existsSync(APP_JSON)) fail(`${APP_JSON} missing`);
  const app = readJson(APP_JSON);
  const expo = app.expo ?? {};
  if (expo.slug !== 'ultramarine') fail(`app.json slug must be "ultramarine", got "${expo.slug}"`);
  if (expo.owner !== 'forebuilder') fail(`app.json owner must be "forebuilder", got "${expo.owner}"`);
  if (!expo.android?.package) fail('app.json android.package missing');

  if (requirePlay) {
    if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH) {
      fail(
        'GOOGLE_SERVICE_ACCOUNT_KEY_PATH env var is not set.\n' +
          'Add this to your ~/.zshrc (or set inline before running):\n' +
          '  export GOOGLE_SERVICE_ACCOUNT_KEY_PATH=~/.config/eas/play-ultramarine.json',
      );
    }
    const keyPath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH.replace(/^~/, process.env.HOME);
    if (!existsSync(keyPath)) fail(`Service account key not found at ${keyPath}`);
  }

  if (requireGh) {
    const ghCheck = spawnSync('gh', ['auth', 'status'], { encoding: 'utf8' });
    if (ghCheck.status !== 0) fail('`gh` CLI not authenticated. Run `gh auth login` and re-run.');
  }
}

// ──────────────────────────────────────────────────────────────
// Stage implementations
// ──────────────────────────────────────────────────────────────

function stageBump(state) {
  log('Stage 1/9 — bump version');
  const bumpKind = FLAGS.major ? '--major' : FLAGS.minor ? '--minor' : '--patch';
  const code = runNode(join(RELEASE_DIR, 'bump.mjs'), [bumpKind]);
  if (code !== 0) throw new Error('bump failed');
  state.versionName = readJson(APP_JSON).expo.version;
  state.headSha = captureCmd('git', ['rev-parse', 'HEAD']).trim();
  log(`  versionName now ${state.versionName}`);
}

function stageNotes(state) {
  log('Stage 2/9 — release notes');
  const args = ['--version-name', state.versionName || '0.0.0', '--out', 'RELEASE_NOTES.md'];
  // Look up the previous release tag's mergedAt cutoff via git tag date.
  const lastTag = (() => {
    const r = spawnSync('git', ['tag', '--list', 'release/*', '--sort=-creatordate'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    return r.stdout.trim().split('\n')[0] || null;
  })();
  if (lastTag) {
    const r = spawnSync('git', ['log', '-1', '--format=%cI', lastTag], { cwd: REPO_ROOT, encoding: 'utf8' });
    const since = r.stdout.trim();
    if (since) args.push('--since', since);
  }
  const code = runNode(join(RELEASE_DIR, 'notes.mjs'), args);
  if (code !== 0) throw new Error('notes generation failed');
  if (!existsSync(RELEASE_NOTES)) throw new Error('RELEASE_NOTES.md not written');
  state.notesPath = RELEASE_NOTES;
  log(`  RELEASE_NOTES.md ready (${readFileSync(RELEASE_NOTES, 'utf8').length} chars)`);
}

function stagePreview(state) {
  log('Stage 3/9 — preview gate');
  const previewArgs = [];
  if (FLAGS.yes) previewArgs.push('--yes');
  const code = runNode(join(RELEASE_DIR, 'preview.mjs'), previewArgs);
  if (code === 10) {
    console.log('');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(' Pipeline aborted at gate.');
    console.log('');
    if (state.completed.includes('bump')) {
      console.log(` A bump commit was made (chore(release): bump version to ${state.versionName}).`);
      console.log(' Your options:');
      console.log(`   • Resume later when ready:  pnpm staging:resume`);
      console.log(`   • Discard the bump:         git reset --hard HEAD~1 && rm -f .release-state.json`);
      console.log(`   • Inspect the diff:         git show HEAD`);
    } else {
      console.log(' No commits were made. Just re-run when ready.');
    }
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    process.exit(10);
  }
  if (code !== 0) throw new Error('preview gate failed');
}

function stageBuild() {
  log('Stage 4/9 — EAS production build (cloud, ~10-20 min)');
  const code = runCmd(
    'eas',
    ['build', '--platform', 'android', '--profile', 'production', '--non-interactive'],
    MOBILE_DIR,
  );
  if (code !== 0) throw new Error('eas build failed');
}

function captureLatestVersionCode() {
  const r = spawnSync(
    'eas',
    ['build:list', '--platform', 'android', '--limit', '1', '--status', 'finished', '--json', '--non-interactive'],
    { cwd: MOBILE_DIR, encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`eas build:list failed: ${r.stderr}`);
  const arr = JSON.parse(r.stdout);
  if (!arr.length) throw new Error('no finished builds found');
  const vc = String(arr[0].appBuildVersion ?? arr[0].appVersionCode ?? arr[0].versionCode ?? '');
  if (!vc) throw new Error(`could not read versionCode from build metadata: ${JSON.stringify(arr[0])}`);
  return vc;
}

function stageSubmit(state) {
  log('Stage 5/9 — submit to Play internal track');
  // eas-cli 19 removed `--key`. The new flow puts `serviceAccountKeyPath`
  // inside eas.json's submit profile, but that file is committed and the
  // key path is per-developer. We solve it by transiently writing the
  // env-var path into eas.json for the duration of the submit, then
  // restoring the original. The patched file is never committed.
  const keyPath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH;
  if (!keyPath) throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY_PATH is not set');
  const easOriginal = readFileSync(EAS_JSON, 'utf8');
  let code;
  try {
    const easConfig = JSON.parse(easOriginal);
    const submitProfile = (easConfig.submit ??= {});
    const production = (submitProfile.production ??= {});
    const android = (production.android ??= {});
    android.serviceAccountKeyPath = keyPath;
    writeFileSync(EAS_JSON, JSON.stringify(easConfig, null, 2) + '\n', 'utf8');
    code = runCmd(
      'eas',
      [
        'submit',
        '--platform', 'android',
        '--profile', 'production',
        '--latest',
        '--non-interactive',
      ],
      MOBILE_DIR,
    );
  } finally {
    writeFileSync(EAS_JSON, easOriginal, 'utf8');
  }
  if (code !== 0) throw new Error('eas submit failed');
  state.versionCode = captureLatestVersionCode();
  log(`  versionCode = ${state.versionCode}`);
}

function stagePromote(state) {
  log('Stage 6/9 — promote to closed testing (alpha)');
  if (!state.versionCode) state.versionCode = captureLatestVersionCode();
  const code = runNode(join(SCRIPTS_DIR, 'promote-to-track.mjs'), [
    '--to-track', 'alpha',
    '--version-code', state.versionCode,
    '--name', `v${state.versionName}`,
    '--notes-file', state.notesPath || RELEASE_NOTES,
  ]);
  if (code !== 0) throw new Error('promote to alpha failed');
}

function stageNotesPush(state) {
  log('Stage 7/9 — push release notes to both tracks');
  for (const track of ['internal', 'alpha']) {
    const code = runNode(join(SCRIPTS_DIR, 'update-play-release-notes.mjs'), [
      '--track', track,
      '--version-code', state.versionCode,
      '--notes-file', state.notesPath || RELEASE_NOTES,
    ]);
    if (code !== 0) throw new Error(`notes push to "${track}" failed`);
  }
}

function stageTag(state) {
  log(`Stage 8/9 — tag release/${state.versionName}`);
  const tag = `release/${state.versionName}`;
  const existing = spawnSync('git', ['tag', '--list', tag], { cwd: REPO_ROOT, encoding: 'utf8' }).stdout.trim();
  if (existing) {
    log(`  tag ${tag} already exists — skipping create`);
  } else {
    const code = runCmd('git', ['tag', '-a', tag, '-m', `Release ${state.versionName} (vc${state.versionCode})`]);
    if (code !== 0) throw new Error('git tag failed');
  }
  // Push tag (best-effort — if origin not configured, log and continue)
  const push = spawnSync('git', ['push', 'origin', tag], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (push.status !== 0) log(`  warning: git push origin ${tag} failed: ${push.stderr.trim()}`);
}

function stageScreenshot(state) {
  log(`Stage 9/9 — archive screenshot for next release's diff`);
  const dst = join(SHOTS_DIR, state.versionName || 'unknown');
  mkdirSync(dst, { recursive: true });
  const html = join(STAGING_DIR, 'website.html');
  if (existsSync(html)) {
    copyFileSync(html, join(dst, 'website.html'));
    log(`  saved ${join(dst, 'website.html')}`);
  } else {
    log(`  apps/staging/website.html not found — skipping (run preview stage to regenerate)`);
  }
}

const STAGE_FNS = {
  bump: stageBump,
  notes: stageNotes,
  preview: stagePreview,
  build: stageBuild,
  submit: stageSubmit,
  promote: stagePromote,
  'notes-push': stageNotesPush,
  tag: stageTag,
  screenshot: stageScreenshot,
};

// ──────────────────────────────────────────────────────────────
// Single-stage entry (pnpm staging:<stage>)
// ──────────────────────────────────────────────────────────────

function runOneStage(name) {
  preamble();
  preflight({ requirePlay: PLAY_STAGES.has(name), requireGh: GH_STAGES.has(name) });
  const state = loadState() ?? newState();
  if (!state.versionName) {
    try {
      state.versionName = readJson(APP_JSON).expo.version;
    } catch {
      /* ignored */
    }
  }
  const fn = STAGE_FNS[name];
  if (!fn) fail(`unknown stage "${name}". Known: ${STAGES.join(', ')}`);
  try {
    fn(state);
    markDone(state, name);
    log(`✓ stage "${name}" complete`);
  } catch (e) {
    saveState(state);
    fail(`stage "${name}" failed: ${e.message}`);
  }
}

// ──────────────────────────────────────────────────────────────
// Full / resume entry (pnpm staging, pnpm staging:resume)
// ──────────────────────────────────────────────────────────────

function runPipeline({ resume }) {
  preamble();
  preflight();

  let state = loadState();
  if (FLAGS.fresh && state) {
    log(`--fresh: clearing existing checkpoint (was at "${resumePoint(state)}")`);
    clearState();
    state = null;
  }
  if (resume) {
    if (!state) fail('no .release-state.json to resume from');
    log(`resuming pipeline — last completed: ${state.completed[state.completed.length - 1] || '(none)'}`);
  } else if (state && state.completed.length > 0) {
    fail(
      `existing .release-state.json found (last completed: "${state.completed[state.completed.length - 1]}").\n` +
        `Run \`pnpm staging:resume\` to continue, or pass --fresh to start over.`,
    );
  } else {
    state = newState();
    saveState(state);
  }

  const start = resumePoint(state) ?? STAGES[0];
  const startIdx = STAGES.indexOf(start);
  log(`starting at stage "${start}" (${startIdx + 1}/${STAGES.length})`);

  for (let i = startIdx; i < STAGES.length; i++) {
    const name = STAGES[i];
    try {
      STAGE_FNS[name](state);
      markDone(state, name);
    } catch (e) {
      saveState(state);
      console.error('');
      console.error(`✖ Stage "${name}" failed: ${e.message}`);
      console.error(`  Fix the underlying issue, then run \`pnpm staging:resume\` to continue.`);
      console.error(`  Or run \`pnpm staging:<stage>\` to re-run an individual stage.`);
      process.exit(1);
    }
  }

  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(` ✓ Release complete`);
  console.log(`   versionName: ${state.versionName}`);
  console.log(`   versionCode: ${state.versionCode}`);
  console.log('   Live on Play internal + closed-testing (alpha) tracks.');
  console.log(`   Tag: release/${state.versionName}`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  clearState();
}

// ──────────────────────────────────────────────────────────────
// Subcommand dispatcher
// ──────────────────────────────────────────────────────────────

function help() {
  console.log(`Usage: pnpm staging [--minor|--major] [--yes] [--fresh]
       pnpm staging:<stage>            # run a single stage
       pnpm staging:resume             # resume after a failure
       pnpm staging:status -- --version-code <vc>

Stages: ${STAGES.join(', ')}
`);
}

const sub = SUBCOMMAND;
if (sub === '--help' || sub === '-h' || FLAGS.help) {
  help();
  process.exit(0);
} else if (!sub) {
  runPipeline({ resume: false });
} else if (sub === 'resume') {
  runPipeline({ resume: true });
} else if (sub === 'status') {
  // Pass through to status.mjs
  const rest = ARGV.slice(ARGV.indexOf('status') + 1);
  process.exit(runNode(join(RELEASE_DIR, 'status.mjs'), rest));
} else if (STAGES.includes(sub)) {
  runOneStage(sub);
} else {
  console.error(`Unknown subcommand "${sub}"`);
  help();
  process.exit(1);
}
