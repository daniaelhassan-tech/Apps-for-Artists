/**
 * gamutSnap — project an external target color onto the closest color a given
 * pigment palette can actually mix.
 *
 * Why this exists: in photo-paint-game we extract a k-color palette from a
 * user's photo. Not every extracted color is reachable from the player's
 * active palette — a neon sign, a saturated sunset, certain skin tones may
 * lie outside the gamut of any combination of the available pigments. We
 * never present an unmixable target to the player, so every photo-derived
 * target is run through gamutSnap first.
 *
 * Returns the closest reachable Lab plus the recipe that achieves it, OR
 * null when no recipe lands within an acceptable ΔE bound (signals the
 * caller to surface a "you need to add a paint" affordance).
 *
 * Built on top of findRecipeFor — same two-stage search (brute force +
 * local refinement), restricted to the supplied palette. See
 * targetGeneration.ts for the algorithm; this module is the photo-paint-
 * facing entry point that adds Lab input and an acceptability threshold.
 */

import type { Pigment } from '@afa/paint-data';
import type { ColorMixer } from './ColorMixer';
import { hexToLab, labToHex } from './conversions';
import { findRecipeFor } from './targetGeneration';
import type { Lab, MixInput } from './types';

export interface GamutSnapOptions {
  /** Mixer used to evaluate candidate recipes. */
  readonly mixer: ColorMixer;
  /**
   * Pigments available to mix from. Defaults to undefined → findRecipeFor uses
   * the full PIGMENTS catalog. Pass the player's active palette to restrict.
   */
  readonly palette?: readonly Pigment[];
  /**
   * Maximum acceptable ΔE2000 distance between target and snapped color.
   * If no recipe achieves at most this distance, gamutSnap returns null.
   * Default: 8 (perceptually noticeable but not jarring). Tune as needed —
   * photo-paint v1 may use a tighter value.
   */
  readonly maxDeltaE?: number;
  /** Optional override for the brute-force trial count. Forwarded to findRecipeFor. */
  readonly trials?: number;
  /** Optional override for the local-search refinement cap. Forwarded to findRecipeFor. */
  readonly refineSteps?: number;
  /** Optional deterministic RNG. */
  readonly rng?: () => number;
}

export interface GamutSnapResult {
  /** The Lab the snapped recipe actually mixes to. */
  readonly snapped: Lab;
  /** Recipe that achieves `snapped` from the supplied palette. */
  readonly recipe: readonly MixInput[];
  /** Perceptual distance between the requested target and the snapped color. */
  readonly deltaE: number;
}

/**
 * Snap a Lab target to the closest color reachable from `options.palette`.
 *
 * - In-gamut target → returns a near-zero deltaE result.
 * - Out-of-gamut target within `maxDeltaE` → returns the best approximation.
 * - Outside `maxDeltaE` → returns null (caller should prompt palette expansion).
 */
export function gamutSnap(target: Lab, options: GamutSnapOptions): GamutSnapResult | null {
  const maxDeltaE = options.maxDeltaE ?? 8;
  const targetHex = labToHex(target);

  const match = findRecipeFor(targetHex, options.mixer, {
    rng: options.rng,
    trials: options.trials,
    refineSteps: options.refineSteps,
    palette: options.palette,
  });

  if (match.deltaE > maxDeltaE) {
    return null;
  }

  return {
    snapped: hexToLab(match.achievedHex),
    recipe: match.recipe,
    deltaE: match.deltaE,
  };
}
