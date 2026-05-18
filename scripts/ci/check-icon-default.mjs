#!/usr/bin/env node
// CI: warn (don't fail) when apps/mobile/assets/icon.png or adaptive-icon.png
// is byte-identical to the Expo template default. Catches the gray-cog icon
// silently shipping to Play.
//
// Exit codes:
//   0 → icons differ from defaults (or no defaults to compare against)
//   2 → at least one icon matches a known default (warning, not failure)

import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// Known Expo-template default MD5s (gathered from apps/mobile/assets/ on a
// fresh create-expo-app scaffold; identical across all worktrees as of v54).
const DEFAULT_HASHES = {
  'icon.png': ['4e3f888fc8475f69fd5fa32f1ad5216a'],
  'adaptive-icon.png': ['97dae5a0e62ad8551d8a31897b425e63'],
  'splash-icon.png': ['97dae5a0e62ad8551d8a31897b425e63'],
};

function md5(path) {
  return createHash('md5').update(readFileSync(path)).digest('hex');
}

function main() {
  let warned = false;
  for (const [name, defaults] of Object.entries(DEFAULT_HASHES)) {
    const path = join(REPO_ROOT, 'apps/mobile/assets', name);
    if (!existsSync(path)) {
      console.log(`[icon-check] ${name}: missing (skipping)`);
      continue;
    }
    const hash = md5(path);
    if (defaults.includes(hash)) {
      console.log(`::warning file=apps/mobile/assets/${name}::Shipping the default Expo ${name} (md5=${hash}). Replace with a real Ultramarine asset before the next release.`);
      warned = true;
    } else {
      console.log(`[icon-check] ${name}: ok (md5=${hash})`);
    }
  }
  process.exit(warned ? 2 : 0);
}

main();
