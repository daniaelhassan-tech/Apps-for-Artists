#!/usr/bin/env node
// Read-only Play API query: which tracks currently contain a given versionCode?
// Helpful for verifying that `pnpm staging:promote` actually landed without
// re-running the promote.
//
// Usage:
//   node scripts/release/status.mjs --version-code 8
//   node scripts/release/status.mjs --version-code 8 --package com.appsforartists.ultramarine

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

async function api(token, method, url) {
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  const text = await r.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = text;
  }
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${typeof data === 'string' ? data : JSON.stringify(data)}`);
  return data;
}

async function main() {
  const a = parseArgs(process.argv);
  const keyPath = expandHome(a.key || process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH);
  const pkg = a.package || 'com.appsforartists.ultramarine';
  const vc = String(a['version-code'] || '');
  if (!keyPath) throw new Error('--key or GOOGLE_SERVICE_ACCOUNT_KEY_PATH required');
  if (!vc) throw new Error('--version-code required');

  const sa = JSON.parse(readFileSync(keyPath, 'utf8'));
  const token = await getToken(sa);
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}`;

  const edit = await api(token, 'POST', `${base}/edits`);

  const tracks = ['internal', 'alpha', 'beta', 'production'];
  console.log(`\nPlay tracks containing versionCode ${vc} (package ${pkg}):\n`);
  for (const t of tracks) {
    try {
      const data = await api(token, 'GET', `${base}/edits/${edit.id}/tracks/${t}`);
      const matches = (data.releases || []).filter((r) => (r.versionCodes || []).map(String).includes(vc));
      if (matches.length) {
        for (const m of matches) {
          console.log(`  ✓ ${t.padEnd(12)} status=${m.status} name="${m.name || '<unset>'}" notes=${m.releaseNotes?.length ? 'yes' : 'no'}`);
        }
      } else {
        console.log(`  · ${t.padEnd(12)} (not present)`);
      }
    } catch (e) {
      console.log(`  ? ${t.padEnd(12)} (${e.message})`);
    }
  }
  console.log('');
}

main().catch((e) => {
  console.error(`[status] FAILED: ${e.message}`);
  process.exit(1);
});
