/*
 * Feature flags — typed booleans that gate in-flight features.
 *
 * See `docs/feature-flags.md` for philosophy. The short version: flags are
 * debt, kept only as long as the feature is in flight or as a kill switch.
 * Compile-time defaults live in `DEFAULT_FLAGS`; runtime overrides are
 * persisted to MMKV via the developer panel and merged on read.
 *
 * Reading: callers should call `getFlags()` (returns a fresh merged object).
 * Writing: `setFlagOverride(key, value)` / `resetFlagOverrides()` from the
 * dev panel. Gameplay code never writes flags.
 */

import { getBackend } from './backend';

export interface FeatureFlags {
  /** Per-axis tuner UI in the Value lesson (feat/value-tuner). */
  valueTuner: boolean;
  /** Cozy My Studio variant — plants, tea, brushes (feat/personalized-studio). */
  personalizedStudio: boolean;
  /** Photo Match game mode. Ships live in the journey-rn-port goal. */
  photoMatch: boolean;
  /** Hue practice lesson (needs color-wheel UI). */
  hueLesson: boolean;
  /** Temperature practice lesson. */
  temperatureLesson: boolean;
  /** Constraint hard-mode toggle on Today's Mix — surfaces after enough clears. */
  noBlackMode: boolean;
  /** Tactile + audio paint feedback via @afa/haptics-audio (feat/haptics-audio-package). */
  haptics: boolean;
  /**
   * New score UI — big aggregate number + per-axis (Value / Hue / Temperature)
   * 0-100 bars in place of the older single ΔE-derived number. Flip off to
   * fall back to the legacy score badge.
   */
  newScoreUi: boolean;
}

export const DEFAULT_FLAGS: FeatureFlags = {
  valueTuner: false,
  personalizedStudio: false,
  photoMatch: true,
  hueLesson: false,
  temperatureLesson: false,
  noBlackMode: false,
  haptics: false,
  newScoreUi: true,
};

const STORAGE_KEY = 'gameshell.featureFlags.overrides';
const CURRENT_VERSION = 1;

interface OverridesEnvelope {
  v: number;
  overrides: Partial<FeatureFlags>;
}

const VALID_KEYS = new Set<keyof FeatureFlags>(
  Object.keys(DEFAULT_FLAGS) as (keyof FeatureFlags)[],
);

function readOverrides(): Partial<FeatureFlags> {
  const raw = getBackend().getString(STORAGE_KEY);
  if (raw == null) return {};
  try {
    const parsed = JSON.parse(raw) as OverridesEnvelope;
    if (parsed?.v !== CURRENT_VERSION) return {};
    if (parsed.overrides == null || typeof parsed.overrides !== 'object') return {};
    const clean: Partial<FeatureFlags> = {};
    for (const [k, v] of Object.entries(parsed.overrides)) {
      if (VALID_KEYS.has(k as keyof FeatureFlags) && typeof v === 'boolean') {
        clean[k as keyof FeatureFlags] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeOverrides(overrides: Partial<FeatureFlags>): void {
  const envelope: OverridesEnvelope = { v: CURRENT_VERSION, overrides };
  getBackend().set(STORAGE_KEY, JSON.stringify(envelope));
}

/**
 * Returns the effective flag set: `DEFAULT_FLAGS` overlaid with any
 * persisted runtime overrides. Always returns a fresh object — mutating
 * the result does not affect subsequent reads.
 */
export function getFlags(): FeatureFlags {
  return { ...DEFAULT_FLAGS, ...readOverrides() };
}

/**
 * Set a single flag override. Persists to MMKV. The next `getFlags()` call
 * reflects the change.
 */
export function setFlagOverride<K extends keyof FeatureFlags>(key: K, value: boolean): void {
  const current = readOverrides();
  writeOverrides({ ...current, [key]: value });
}

/**
 * Wipe every persisted override. The next `getFlags()` returns `DEFAULT_FLAGS`.
 * Used by the dev panel's "Reset all flags" button.
 */
export function resetFlagOverrides(): void {
  getBackend().delete(STORAGE_KEY);
}
