#!/usr/bin/env node
// Push release notes to a Google Play track release.
// No npm deps — pure Node + crypto for JWT signing.
//
// Usage:
//   node scripts/update-play-release-notes.mjs \
//     --key ~/.config/eas/play-ultramarine.json \
//     --package com.appsforartists.ultramarine \
//     --track internal \
//     --version-code 4 \
//     --notes-file notes.txt
//
// Reads --key, falls back to $GOOGLE_SERVICE_ACCOUNT_KEY_PATH env var.

import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { homedir } from 'node:os';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      out[k.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return out;
}

const expandHome = (p) => (p && p.startsWith('~') ? p.replace(/^~/, homedir()) : p);

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${claim}`);
  const sig = signer.sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${head}.${claim}.${sig}`,
    }),
  });
  if (!r.ok) throw new Error(`oauth: ${r.status} ${await r.text()}`);
  return (await r.json()).access_token;
}

async function api(token, method, url, body) {
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = text; }
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${typeof data === 'string' ? data : JSON.stringify(data)}`);
  return data;
}

async function main() {
  const a = parseArgs(process.argv);
  const keyPath = expandHome(a.key || process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH);
  const pkg = a.package || 'com.appsforartists.ultramarine';
  const track = a.track || 'internal';
  const vc = String(a['version-code'] || '');
  const lang = a.language || 'en-US';
  let notes = a.notes;
  if (!notes && a['notes-file']) notes = readFileSync(expandHome(a['notes-file']), 'utf8');
  if (!keyPath) throw new Error('--key or GOOGLE_SERVICE_ACCOUNT_KEY_PATH required');
  if (!vc) throw new Error('--version-code required');
  if (!notes) throw new Error('--notes or --notes-file required');
  notes = notes.trim();

  const sa = JSON.parse(readFileSync(keyPath, 'utf8'));
  console.log(`[notes] auth: ${sa.client_email}`);
  const token = await getAccessToken(sa);

  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}`;
  console.log(`[notes] opening edit for ${pkg}…`);
  const edit = await api(token, 'POST', `${base}/edits`, {});

  console.log(`[notes] reading track "${track}"…`);
  const cur = await api(token, 'GET', `${base}/edits/${edit.id}/tracks/${track}`);
  const releases = cur.releases || [];
  const target = releases.find((r) => (r.versionCodes || []).map(String).includes(vc));
  if (!target) {
    throw new Error(`No release on track "${track}" matches versionCode ${vc}. Found: ${releases.map((r) => `[vc=${r.versionCodes}]`).join(', ') || 'none'}`);
  }
  target.releaseNotes = [{ language: lang, text: notes }];

  console.log(`[notes] PUT track "${track}" with ${notes.length} chars (${lang})`);
  await api(token, 'PUT', `${base}/edits/${edit.id}/tracks/${track}`, { releases });

  console.log(`[notes] commit…`);
  await api(token, 'POST', `${base}/edits/${edit.id}:commit`, {});
  console.log(`[notes] done: ${pkg} ${track} vc=${vc} now has release notes`);
}

main().catch((err) => {
  console.error('[notes] FAILED:', err.message);
  process.exit(1);
});
