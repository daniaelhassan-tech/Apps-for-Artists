/*
 * The active palette — the player's currently-available set of pigments,
 * persisted across sessions. Both color-match-game and (future)
 * photo-paint-game read from this single source instead of hardcoding the
 * dock contents in a per-mode constant.
 *
 * Storage shape: a JSON array of pigment IDs (strings — `Pigment['id']` from
 * @afa/paint-data), wrapped in a versioned envelope under a single MMKV key
 * (`gameshell.player.activePalette`). Distinct from per-mode state — the
 * active palette is player-global.
 *
 * Defaults: when nothing is stored (fresh install or wipe), `getActivePalette`
 * returns `STARTER_DOCK_IDS` from @afa/paint-data. Same fallback applies when
 * the stored envelope has a mismatched schema version — newer versions can
 * migrate by reading the raw envelope and writing back the new shape, but
 * v1 just wipes-and-resets on version mismatch.
 *
 * Mutation: `setActivePalette` replaces wholesale; `addPigment` appends a
 * single id (idempotent — a no-op if the id is already present). There is no
 * `removePigment` in v1 — the active palette only grows, never shrinks.
 * Future progression / reset features may need removal; that's a separate
 * decision.
 */

import { STARTER_DOCK_IDS } from '@afa/paint-data';
import { getBackend } from './backend';

/** A pigment id (`Pigment['id']` from @afa/paint-data). */
export type PigmentId = string;

const STORAGE_KEY = 'gameshell.player.activePalette';
const CURRENT_VERSION = 1;

interface ActivePaletteEnvelope {
  v: number;
  /** Pigment ids in canonical order. Order is preserved across read/write. */
  ids: readonly PigmentId[];
}

function readEnvelope(): ActivePaletteEnvelope | null {
  const raw = getBackend().getString(STORAGE_KEY);
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw) as ActivePaletteEnvelope;
    if (parsed?.v !== CURRENT_VERSION) return null;
    if (!Array.isArray(parsed.ids)) return null;
    if (!parsed.ids.every((x): x is string => typeof x === 'string')) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeEnvelope(ids: readonly PigmentId[]): void {
  const envelope: ActivePaletteEnvelope = { v: CURRENT_VERSION, ids };
  getBackend().set(STORAGE_KEY, JSON.stringify(envelope));
}

/**
 * Returns the player's active palette. Always returns a non-empty array:
 *   - If nothing is stored, returns `STARTER_DOCK_IDS` (the canonical 12).
 *   - If the stored envelope is corrupt or has a mismatched schema, also
 *     returns `STARTER_DOCK_IDS` (silent recovery — the player's existing
 *     state is preserved on disk until the next write).
 *
 * The returned array is a fresh copy each call; mutating it does not affect
 * subsequent reads or stored state.
 */
export function getActivePalette(): PigmentId[] {
  const env = readEnvelope();
  if (env == null) return [...STARTER_DOCK_IDS];
  return [...env.ids];
}

/**
 * Replaces the active palette wholesale. Used when a player picks a
 * non-default starter set (e.g. the value-comprehension tutorial with a
 * 3-pigment palette) or when migration logic needs to rewrite the slot.
 *
 * Empty arrays are rejected — the active palette must never be empty.
 */
export function setActivePalette(ids: readonly PigmentId[]): void {
  if (ids.length === 0) {
    throw new Error('setActivePalette: ids must be non-empty');
  }
  writeEnvelope(ids);
}

/**
 * Appends a single pigment to the active palette. Idempotent — if the
 * pigment is already present, the call is a no-op (no reorder, no re-write).
 *
 * This is the primary mutator used by photo-paint-game when a player adds a
 * pigment from the library to reach a target color: pigment is appended to
 * the dock, persists to next session, available across all modes that read
 * the active palette.
 */
export function addPigment(id: PigmentId): void {
  const current = readEnvelope()?.ids ?? STARTER_DOCK_IDS;
  if (current.includes(id)) return;
  writeEnvelope([...current, id]);
}

/**
 * Wipes the stored active palette. The next `getActivePalette` will return
 * `STARTER_DOCK_IDS`. Used by reset / dev affordances; should not be invoked
 * by gameplay.
 */
export function clearActivePalette(): void {
  getBackend().delete(STORAGE_KEY);
}
