/*
 * Color-match game state. The state is just (target, recipe-so-far). The
 * UI deposits into the FluidCanvas for visual feedback, but scoring is
 * driven analytically off the recipe via SubtractiveMixer + ΔE2000 — the
 * fluid sim is the renderer, not the source of truth.
 */

import {
  hexToLab,
  pickRandomAchievableTarget,
  scoreFromDeltaE,
  SubtractiveMixer,
  deltaE2000,
} from '@afa/color-engine';
import type { MixInput } from '@afa/color-engine';

const MIXER = new SubtractiveMixer();

export interface ColorMatchState {
  /** Target color the player is trying to match, as #RRGGBB. */
  readonly targetHex: string;
  /** Cumulative deposit recipe. Map of pigmentId → grams. */
  readonly recipe: Readonly<Record<string, number>>;
}

export interface ColorMatchScore {
  /** Predicted mix color from the deposited recipe, as #RRGGBB. */
  readonly mixedHex: string;
  /** Perceptual distance from target to mix (CIEDE2000). */
  readonly deltaE: number;
  /** Closeness, 0–100. Higher is better. */
  readonly score: number;
}

/** Convert the state recipe to MixInput[] for the engine. */
export function recipeAsMixInputs(state: ColorMatchState): MixInput[] {
  return Object.entries(state.recipe)
    .filter(([, g]) => g > 0)
    .map(([pigmentId, grams]) => ({ pigmentId, grams }));
}

export function initialState(seed: number): ColorMatchState {
  // Deterministic seeded RNG so the same seed always yields the same target.
  // Math.random isn't deterministic, so we use a tiny LCG.
  let s = seed >>> 0 || 1;
  const rng = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
  const target = pickRandomAchievableTarget(MIXER, { rng });
  return {
    targetHex: target.hex,
    recipe: {},
  };
}

export function scoreState(state: ColorMatchState): ColorMatchScore {
  const inputs = recipeAsMixInputs(state);
  if (inputs.length === 0) {
    // No paint deposited yet — return a neutral baseline (max distance).
    return { mixedHex: '#000000', deltaE: 100, score: 0 };
  }
  const mixedLab = MIXER.mix(inputs);
  const targetLab = hexToLab(state.targetHex);
  const dE = deltaE2000(mixedLab, targetLab);
  // Convert Lab → hex inline to avoid an extra dependency import; we only
  // need the predicted hex for the UI swatch.
  // Re-mix and grab hex via SubtractiveMixer's helper would be cleaner, but
  // labToHex is in color-engine and we already use it transitively.
  return {
    mixedHex: labToHexLocal(mixedLab),
    deltaE: dE,
    score: scoreFromDeltaE(dE),
  };
}

// Local labToHex re-exposed for the score function. Imported lazily to keep
// the public state.ts surface clean.
import { labToHex } from '@afa/color-engine';
function labToHexLocal(lab: { L: number; a: number; b: number }): string {
  return labToHex(lab);
}

/** Add a unit of pigment to the recipe (one splat = `grams` units). */
export function depositPigment(
  state: ColorMatchState,
  pigmentId: string,
  grams: number,
): ColorMatchState {
  const prev = state.recipe[pigmentId] ?? 0;
  return {
    ...state,
    recipe: { ...state.recipe, [pigmentId]: prev + grams },
  };
}

/** Reset the deposit recipe; keep the target. */
export function clearRecipe(state: ColorMatchState): ColorMatchState {
  return { ...state, recipe: {} };
}

/** Re-roll the target (and clear the recipe). Avoids picking near the prior target. */
export function newTarget(state: ColorMatchState, seed: number): ColorMatchState {
  let s = seed >>> 0 || 1;
  const rng = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
  const target = pickRandomAchievableTarget(MIXER, {
    rng,
    excludeHex: state.targetHex,
    excludeDeltaE: 12,
  });
  return { targetHex: target.hex, recipe: {} };
}
