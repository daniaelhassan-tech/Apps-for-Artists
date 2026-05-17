#!/usr/bin/env node
// Promote a release from one Play Console track to another (same AAB,
// no rebuild). Used to start the closed-testing 14-day clock by copying
// an already-submitted internal release onto alpha.
//
// Usage:
//   node scripts/promote-to-track.mjs \
//     --key ~/.config/eas/play-ultramarine.json \
//     --package com.appsforartists.ultramarine \
//     --version-code 4 \
//     --to-track alpha \
//     --name 1.0.0 \
//     --notes-file notes.txt \
//     [--status completed]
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

async function getToken(sa) {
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
  const s = createSign('RSA-SHA256');
  s.update(`${head}.${claim}`);
  const sig = s.sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${head}.${claim}.${sig}`,
    }),
  });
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

const a = parseArgs(process.argv);
const keyPath = expandHome(a.key || process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH);
const pkg = a.package || 'com.appsforartists.ultramarine';
const vc = String(a['version-code'] || '');
const toTrack = a['to-track'];
const status = a.status || 'completed';
const lang = a.language || 'en-US';
let notes = a.notes;
if (!notes && a['notes-file']) notes = readFileSync(expandHome(a['notes-file']), 'utf8');
if (!vc || !toTrack) throw new Error('--version-code and --to-track are required');

const sa = JSON.parse(readFileSync(keyPath, 'utf8'));
console.log(`[promote] auth: ${sa.client_email}`);
const token = await getToken(sa);

const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}`;
console.log(`[promote] opening edit…`);
const edit = await api(token, 'POST', `${base}/edits`, {});

const release = {
  name: a.name || `vc${vc}`,
  versionCodes: [vc],
  status,
  releaseNotes: notes ? [{ language: lang, text: notes.trim() }] : undefined,
};
console.log(`[promote] PUT track "${toTrack}" with release ${JSON.stringify({ vc, status, hasNotes: Boolean(notes) })}`);
await api(token, 'PUT', `${base}/edits/${edit.id}/tracks/${toTrack}`, { releases: [release] });

console.log(`[promote] commit…`);
await api(token, 'POST', `${base}/edits/${edit.id}:commit`, {});
console.log(`[promote] done: ${pkg} ${toTrack} vc=${vc} status=${status}`);
