/*
 * Persisted journey state — orientation completion, streak, cleared days.
 *
 * Mirrors the shape of the prototype's `state` object but only includes
 * fields the React Native shell needs. Persisted to MMKV directly under a
 * single namespaced key, separate from per-mode state.
 *
 * Phases add fields here as they come online:
 *   Phase 2: orientationDone
 *   Phase 3+: streak, cleared (date-keyed), hasPass, …
 */

import { MMKV } from 'react-native-mmkv';

const STORAGE_KEY = 'journey.state';
const CURRENT_VERSION = 1;

export interface JourneyState {
  orientationDone: boolean;
  /** Consecutive days cleared. */
  streak: number;
  /** Per-day cleared records, keyed by YYYY-MM-DD. */
  cleared: Record<string, ClearedDay>;
  /** Mocked Studio Pass entitlement until RevenueCat lands. */
  hasPass: boolean;
  /** Id of the currently-active pigment set (from PIGMENT_SETS). */
  activeSetId: string;
  /** Pigment ids selected in Studio Mix. Empty until the player picks. */
  customSetPigments: readonly string[];
}

export interface ClearedDay {
  /** Best ΔE achieved across attempts for the day. */
  bestDeltaE: number;
  /** Hex of the player's best swatch. */
  bestHex: string;
  /** All attempt swatches captured (up to 6). */
  attempts: string[];
}

export const DEFAULT_JOURNEY_STATE: JourneyState = {
  orientationDone: false,
  streak: 0,
  cleared: {},
  hasPass: false,
  activeSetId: 'carder',
  customSetPigments: [],
};

interface Envelope {
  v: number;
  data: JourneyState;
}

const storage = new MMKV({ id: 'journey' });

export function loadJourneyState(): JourneyState {
  const raw = storage.getString(STORAGE_KEY);
  if (raw == null) return { ...DEFAULT_JOURNEY_STATE };
  try {
    const parsed = JSON.parse(raw) as Envelope;
    if (parsed?.v !== CURRENT_VERSION) return { ...DEFAULT_JOURNEY_STATE };
    return { ...DEFAULT_JOURNEY_STATE, ...parsed.data };
  } catch {
    return { ...DEFAULT_JOURNEY_STATE };
  }
}

export function saveJourneyState(state: JourneyState): void {
  const envelope: Envelope = { v: CURRENT_VERSION, data: state };
  storage.set(STORAGE_KEY, JSON.stringify(envelope));
}

export function patchJourneyState(patch: Partial<JourneyState>): JourneyState {
  const next = { ...loadJourneyState(), ...patch };
  saveJourneyState(next);
  return next;
}

export function clearJourneyState(): void {
  storage.delete(STORAGE_KEY);
}
