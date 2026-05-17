#!/usr/bin/env node
// Generate Google Play release notes from PR titles merged to main.
//
// Defaults:
//   • Look at the last 5 merged PRs whose base is "main"
//   • Filter out internal-only categories (chore, ci, build, docs, test)
//   • Cap the result at 500 characters (Play's per-locale limit)
//
// Usage:
//   node scripts/generate-release-notes.mjs --version-name 1.0.0 --version-code 4 > notes.txt
//
// Pass --since "2026-05-17T15:00:00Z" to only include PRs merged after a
// timestamp (the orchestrator passes the previous build's createdAt).
// Pass --limit N to look at the last N PRs (default 5).
//
// Override: if RELEASE_NOTES.md exists at repo root, its contents are used
// verbatim (still capped at 500 chars unless --no-cap is passed).

import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const val = argv[i + 1];
      if (val && !val.startsWith('--')) {
        out[key] = val;
        i++;
      } else {
        out[key] = true;
      }
    }
  }
  return out;
}

const SKIP_PREFIXES = ['chore', 'ci', 'build', 'docs', 'test'];
const skipPR = (title) => SKIP_PREFIXES.some((p) => new RegExp(`^${p}(\\(|:)`, 'i').test(title));

function cleanTitle(title) {
  // Strip "feat(scope): " or "fix: " prefix for user-facing notes
  return title.replace(/^(feat|fix|perf|refactor)(\([^)]+\))?:\s*/i, '').trim();
}

function fromPRs(limit, since) {
  const json = execSync(
    `gh pr list --base main --state merged --limit ${limit} --json number,title,mergedAt`,
    { cwd: REPO_ROOT, encoding: 'utf8' },
  );
  const prs = JSON.parse(json);
  const sinceTs = since ? Date.parse(since) : 0;
  return prs
    .filter((p) => !skipPR(p.title))
    .filter((p) => !sinceTs || Date.parse(p.mergedAt) > sinceTs)
    .map((p) => `• ${cleanTitle(p.title)}`);
}

const a = parseArgs(process.argv);
const versionName = a['version-name'] || '';
const versionCode = a['version-code'] || '';
const limit = Number(a.limit || 5);
const since = a.since;
const capChars = a['no-cap'] ? Infinity : 500;

const overridePath = resolve(REPO_ROOT, 'RELEASE_NOTES.md');
let body;
if (existsSync(overridePath)) {
  body = readFileSync(overridePath, 'utf8').trim();
  console.error(`[notes] using RELEASE_NOTES.md override (${body.length} chars)`);
} else {
  const lines = fromPRs(limit, since);
  if (lines.length === 0) {
    console.error('[notes] no qualifying PRs found; writing minimal blurb');
    lines.push('• Minor updates and fixes.');
  }
  const header = versionName && versionCode ? `v${versionName} (build ${versionCode})\n\n` : '';
  body = `${header}New in this build:\n${lines.join('\n')}`;
  console.error(`[notes] drafted from ${lines.length} PRs (${body.length} chars${since ? `, since ${since}` : ''})`);
}

if (body.length > capChars) {
  body = body.slice(0, capChars - 1).trim() + '…';
  console.error(`[notes] truncated to ${capChars} chars`);
}

process.stdout.write(body + '\n');
