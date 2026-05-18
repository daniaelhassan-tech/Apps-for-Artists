#!/usr/bin/env node
// Bump apps/mobile/app.json expo.version per semver and commit.
//
// Usage:
//   node scripts/release/bump.mjs            # patch (default)
//   node scripts/release/bump.mjs --minor
//   node scripts/release/bump.mjs --major
//   node scripts/release/bump.mjs --print    # print new version, do not write
//
// Refuses to run if the working tree is dirty so the bump commit is the only
// change. Commit message: `chore(release): bump version to <new>`.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const APP_JSON = join(REPO_ROOT, 'apps/mobile/app.json');

function parseArgs(argv) {
  const out = { kind: 'patch', print: false };
  for (const a of argv.slice(2)) {
    if (a === '--patch') out.kind = 'patch';
    else if (a === '--minor') out.kind = 'minor';
    else if (a === '--major') out.kind = 'major';
    else if (a === '--print') out.print = true;
  }
  return out;
}

export function bumpSemver(version, kind) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version).trim());
  if (!m) throw new Error(`not a semver: ${version}`);
  let [maj, min, pat] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (kind === 'major') {
    maj += 1;
    min = 0;
    pat = 0;
  } else if (kind === 'minor') {
    min += 1;
    pat = 0;
  } else {
    pat += 1;
  }
  return `${maj}.${min}.${pat}`;
}

function gitClean() {
  const r = spawnSync('git', ['status', '--porcelain'], { cwd: REPO_ROOT, encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() === '';
}

function commitBump(newVersion) {
  const add = spawnSync('git', ['add', APP_JSON], { cwd: REPO_ROOT, stdio: 'inherit' });
  if (add.status !== 0) throw new Error('git add failed');
  const msg = `chore(release): bump version to ${newVersion}`;
  const commit = spawnSync('git', ['commit', '-m', msg], { cwd: REPO_ROOT, stdio: 'inherit' });
  if (commit.status !== 0) throw new Error('git commit failed');
}

function main() {
  const args = parseArgs(process.argv);
  const app = JSON.parse(readFileSync(APP_JSON, 'utf8'));
  const current = app.expo?.version;
  if (!current) throw new Error(`apps/mobile/app.json expo.version missing`);
  const next = bumpSemver(current, args.kind);

  if (args.print) {
    process.stdout.write(`${next}\n`);
    return;
  }

  if (!gitClean()) {
    console.error('[bump] working tree is dirty — commit or stash changes before bumping');
    process.exit(2);
  }

  app.expo.version = next;
  writeFileSync(APP_JSON, JSON.stringify(app, null, 2) + '\n');
  console.log(`[bump] ${current} → ${next} (${args.kind})`);
  commitBump(next);
  console.log(`[bump] committed`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (e) {
    console.error(`[bump] FAILED: ${e.message}`);
    process.exit(1);
  }
}
