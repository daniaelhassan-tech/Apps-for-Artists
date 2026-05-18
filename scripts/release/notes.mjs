#!/usr/bin/env node
// Generate user-facing release notes from merged PRs.
//
// Two modes:
//   1. AI-summarized (if ANTHROPIC_API_KEY is set): pass PR titles + bodies to
//      Claude and get 1-2 user-facing sentences back.
//   2. Bulleted fallback: clean PR titles (strip conventional-commit prefixes)
//      and render as a bullet list with a friendly header.
//
// Override: if RELEASE_NOTES.md exists at the repo root, its contents are used
// verbatim (still capped at 500 chars unless --no-cap).
//
// Usage:
//   node scripts/release/notes.mjs \
//     --version-name 1.0.7 \
//     --version-code 8 \
//     [--since 2026-05-17T00:00:00Z] \
//     [--limit 10] \
//     [--no-cap] \
//     [--out RELEASE_NOTES.md]
//
// If --out is set, writes to that file. Otherwise prints to stdout.

import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const SKIP_PREFIXES = ['chore', 'ci', 'build', 'docs', 'test'];
const skipPR = (title) => SKIP_PREFIXES.some((p) => new RegExp(`^${p}(\\(|:)`, 'i').test(title));

function cleanTitle(title) {
  return title.replace(/^(feat|fix|perf|refactor)(\([^)]+\))?:\s*/i, '').trim();
}

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const key = k.slice(2);
    const val = argv[i + 1];
    if (val && !val.startsWith('--')) {
      out[key] = val;
      i++;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function fetchPRs(limit, since) {
  const json = execSync(
    `gh pr list --base main --state merged --limit ${limit} --json number,title,body,mergedAt`,
    { cwd: REPO_ROOT, encoding: 'utf8' },
  );
  const prs = JSON.parse(json);
  const sinceTs = since ? Date.parse(since) : 0;
  return prs
    .filter((p) => !skipPR(p.title))
    .filter((p) => !sinceTs || Date.parse(p.mergedAt) > sinceTs);
}

async function aiSummarize(prs, versionName) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const prText = prs
    .map((p) => {
      const title = cleanTitle(p.title);
      const body = (p.body || '').slice(0, 800).trim();
      return `PR #${p.number}: ${title}\n${body}`;
    })
    .join('\n\n---\n\n');
  const prompt = `These pull requests just shipped in version ${versionName} of a calm, ASMR-style color-mixing mobile game. Summarize what's new for a non-technical user in 1-2 short sentences (max 400 chars total). No commit-style language, no PR numbers, no version headers. Just describe what improved from a player's perspective.\n\n${prText}\n\nWrite only the user-facing summary, nothing else.`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 400,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) {
    console.error(`[notes] AI summarization failed: ${res.status} ${await res.text()}`);
    return null;
  }
  const data = await res.json();
  const text = data.content?.[0]?.text?.trim();
  return text || null;
}

function bulletFallback(prs, versionName, versionCode) {
  const lines = prs.length
    ? prs.map((p) => `• ${cleanTitle(p.title)}`)
    : ['• Minor updates and fixes.'];
  const header = versionName && versionCode ? `v${versionName} (build ${versionCode})\n\n` : '';
  return `${header}New in this build:\n${lines.join('\n')}`;
}

async function main() {
  const a = parseArgs(process.argv);
  const versionName = a['version-name'] || '';
  const versionCode = a['version-code'] || '';
  const limit = Number(a.limit || 10);
  const since = a.since;
  const capChars = a['no-cap'] ? Infinity : 500;
  const outPath = a.out;

  const overridePath = join(REPO_ROOT, 'RELEASE_NOTES.md');
  let body;
  if (existsSync(overridePath)) {
    body = readFileSync(overridePath, 'utf8').trim();
    console.error(`[notes] using RELEASE_NOTES.md override (${body.length} chars)`);
  } else {
    const prs = fetchPRs(limit, since);
    const ai = await aiSummarize(prs, versionName);
    if (ai) {
      body = ai;
      console.error(`[notes] AI-summarized from ${prs.length} PRs (${body.length} chars)`);
    } else {
      body = bulletFallback(prs, versionName, versionCode);
      console.error(`[notes] bullet fallback from ${prs.length} PRs (${body.length} chars)`);
    }
  }

  if (body.length > capChars) {
    body = body.slice(0, capChars - 1).trim() + '…';
    console.error(`[notes] truncated to ${capChars} chars`);
  }

  if (outPath) {
    writeFileSync(resolve(REPO_ROOT, outPath), body + '\n');
    console.error(`[notes] wrote ${outPath}`);
  } else {
    process.stdout.write(body + '\n');
  }
}

main().catch((e) => {
  console.error(`[notes] FAILED: ${e.message}`);
  process.exit(1);
});
