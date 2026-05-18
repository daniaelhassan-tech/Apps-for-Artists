// Release-pipeline checkpoint store. Written to .release-state.json at the
// repo root (gitignored). Lets `pnpm staging` resume after a mid-pipeline
// failure without re-doing stages that already succeeded.

import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const STATE_FILE = join(REPO_ROOT, '.release-state.json');

export const STAGES = [
  'bump',
  'notes',
  'preview',
  'build',
  'submit',
  'promote',
  'notes-push',
  'tag',
  'screenshot',
];

export function loadState() {
  if (!existsSync(STATE_FILE)) return null;
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return null;
  }
}

export function saveState(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

export function clearState() {
  if (existsSync(STATE_FILE)) unlinkSync(STATE_FILE);
}

export function newState() {
  return {
    startedAt: new Date().toISOString(),
    completed: [],
    versionName: null,
    versionCode: null,
    notesPath: null,
    headSha: null,
  };
}

export function markDone(state, stage) {
  if (!state.completed.includes(stage)) state.completed.push(stage);
  saveState(state);
}

export function resumePoint(state) {
  if (!state) return STAGES[0];
  for (const s of STAGES) if (!state.completed.includes(s)) return s;
  return null;
}
