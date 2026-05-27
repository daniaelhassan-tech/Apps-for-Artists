/*
 * MMKV-backed save layer for game-mode state.
 *
 * API: synchronous load / save / clear, keyed by modeId. Schema-versioned
 * so future state-shape changes can be migrated or wiped without breaking
 * older installs.
 *
 * Each persisted blob is wrapped in a `PersistedEnvelope` that carries
 * the schema version. On read, if the version doesn't match `CURRENT_VERSION`,
 * the slot is wiped — modes that want migration should explicitly bump
 * their own internal schema and version-check on hydrate.
 *
 * The MMKV backend lives in `backend.ts`; this module is the per-mode
 * envelope layer on top.
 */

import { getBackend } from './backend';

const STORAGE_PREFIX = 'gameshell.mode.';
const CURRENT_VERSION = 1;

interface PersistedEnvelope<T> {
  v: number;
  data: T;
}

function keyFor(modeId: string): string {
  return `${STORAGE_PREFIX}${modeId}`;
}

/** Load persisted state for a mode. Returns null when nothing is stored or schema mismatches. */
export function loadState<T>(modeId: string): T | null {
  const raw = getBackend().getString(keyFor(modeId));
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw) as PersistedEnvelope<T>;
    if (parsed?.v !== CURRENT_VERSION) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

/** Persist state for a mode. Synchronous; safe to call from every onStateChange. */
export function saveState<T>(modeId: string, state: T): void {
  const envelope: PersistedEnvelope<T> = { v: CURRENT_VERSION, data: state };
  getBackend().set(keyFor(modeId), JSON.stringify(envelope));
}

/** Wipe persisted state for a mode. Used when a player resets a save. */
export function clearState(modeId: string): void {
  getBackend().delete(keyFor(modeId));
}

// Test-only backend override now lives in ./backend; re-export for any
// callers that still import it from here.
export { __setBackendForTesting } from './backend';
