/**
 * Target-color generation and inverse-mix recipe search.
 *
 * Why this exists: targets in Apps for Artists are real-world colors, not a
 * fixed named-recipe catalog. Two operations are needed:
 *
 *   1. Generate a random target that is provably reachable from the 12 starter
 *      pigments. We do this by rolling a random recipe and mixing it through
 *      the engine — the result is achievable by construction, and the recipe
 *      that produced it is known by construction.
 *
 *   2. Given any external target hex (e.g. later: a color sampled from a
 *      user's photo), find the recipe of pigment-grams that mixes closest to
 *      it. Brute-force search over random sparse recipes, then local-search
 *      refine. We don't gradient-descend in 12D because ΔE2000 is non-smooth
 *      there; brute-force + hill-climb is robust and fast (<100ms on a Pixel).
 *
 * Operates on the `ColorMixer` interface — works with SubtractiveMixer today
 * and any future implementation (Kubelka-Munk, mixbox, etc.).
 */

import { PIGMENTS, type Pigment } from '@afa/paint-data';
import type { ColorMixer } from './ColorMixer';
import { hexToLab, labToHex } from './conversions';
import { deltaE2000 } from './scoring';
import type { Lab, MixInput } from './types';

// ─── Random number generation ───────────────────────────────────────────────

/**
 * Mulberry32 — small deterministic PRNG, used when tests need reproducibility.
 * Production code defaults to Math.random.
 */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Sparse-recipe sampler ──────────────────────────────────────────────────

/**
 * Roll a random recipe of `k` distinct pigments, each at 1..maxGrams grams.
 * Biased to favor:
 *   - k=2..3 so colors stay readable, not muddy
 *   - occasionally include white (PW6) for tints
 *
 * `k` is always ≥ 2: every target color must require mixing at least two
 * pigments. A single-pigment target would defeat the whole "mix to match"
 * puzzle — the player could just tap one swatch and full-mix. (Caller can
 * cap with maxPigments; if maxPigments < 2 we still floor at 2 because the
 * "must be mixable" invariant overrides the cap.)
 */
function randomSparseRecipe(
  rng: () => number,
  maxPigments: number,
  maxGrams: number,
  palette: readonly Pigment[] = PIGMENTS,
): MixInput[] {
  const r = rng();
  let k: number;
  if (r < 0.55) k = 2;
  else if (r < 0.85) k = 3;
  else k = Math.min(maxPigments, 4);
  k = Math.max(2, Math.min(k, maxPigments, palette.length));

  const indices = pickKDistinctIndices(palette.length, k, rng);

  // 35% chance to ensure white is in the recipe (produces tinted colors)
  if (rng() < 0.35) {
    const whiteIdx = palette.findIndex((p) => p.id === 'PW6');
    if (whiteIdx >= 0 && !indices.includes(whiteIdx)) {
      indices[0] = whiteIdx;
    }
  }

  return indices.map((i) => ({
    pigmentId: palette[i].id,
    grams: 1 + Math.floor(rng() * maxGrams),
  }));
}

function pickKDistinctIndices(n: number, k: number, rng: () => number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < k && i < n; i++) {
    const j = i + Math.floor(rng() * (n - i));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, k);
}

// ─── pickRandomAchievableTarget ─────────────────────────────────────────────

export interface RandomTarget {
  /** The hex resulting from mixing `recipe` through the supplied mixer. */
  readonly hex: string;
  /** The recipe that produces `hex`. */
  readonly recipe: readonly MixInput[];
  /**
   * Optional curated display name (e.g. "Burnt sienna"). When provided the
   * mode UI uses this verbatim instead of running the procedural describeHex
   * fallback — which can flip a curated "Burnt sienna" to a generic
   * "orange" because the daily-target hex doesn't sit inside the catalog's
   * ΔE threshold for any painterly name. Procedural targets leave it null
   * and the consumer falls back to its own derivation.
   */
  readonly name?: string;
}

export interface PickTargetOptions {
  readonly rng?: () => number;
  readonly maxPigments?: number;
  readonly maxGrams?: number;
  /**
   * If provided, the generator rejects results within `excludeDeltaE` of
   * `excludeHex` and re-rolls. Useful to avoid handing the player the same
   * target twice in a row.
   */
  readonly excludeHex?: string;
  readonly excludeDeltaE?: number;
  /** Hard cap on re-roll attempts before returning whatever we last got. */
  readonly maxAttempts?: number;
  /**
   * Pigments available to draw the recipe from. Defaults to the full PIGMENTS catalog.
   */
  readonly palette?: readonly Pigment[];
}

export function pickRandomAchievableTarget(
  mixer: ColorMixer,
  options: PickTargetOptions = {},
): RandomTarget {
  const rng = options.rng ?? Math.random;
  const maxPigments = options.maxPigments ?? 4;
  const maxGrams = options.maxGrams ?? 5;
  const maxAttempts = options.maxAttempts ?? 8;
  const palette = options.palette ?? PIGMENTS;
  const excludeLab = options.excludeHex ? hexToLab(options.excludeHex) : null;
  const excludeDeltaE = options.excludeDeltaE ?? 8;

  let last: { hex: string; recipe: MixInput[] } | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const recipe = randomSparseRecipe(rng, maxPigments, maxGrams, palette);
    const lab = mixer.mix(recipe);
    const hex = labToHex(lab);
    last = { hex, recipe };
    if (excludeLab && deltaE2000(lab, excludeLab) < excludeDeltaE) {
      continue; // too close to the excluded color — re-roll
    }
    return { hex, recipe };
  }
  return last!; // never returned for normal inputs
}

// ─── findRecipeFor — inverse-mix search ─────────────────────────────────────

export interface RecipeMatch {
  /** Recipe that best approximates the requested hex. */
  readonly recipe: readonly MixInput[];
  /** Hex the recipe actually mixes to (may differ from the target). */
  readonly achievedHex: string;
  /** Perceptual distance ΔE2000 between requested and achieved. */
  readonly deltaE: number;
}

export interface FindRecipeOptions {
  readonly rng?: () => number;
  /** How many random sparse recipes to try in the initial search. */
  readonly trials?: number;
  /** Cap on local-search refinement steps (no-improvement → early stop). */
  readonly refineSteps?: number;
  readonly maxPigments?: number;
  readonly maxGrams?: number;
  /**
   * Pigments available to mix from. Defaults to the full PIGMENTS catalog.
   * Pass a subset to restrict the search to a player's active palette.
   */
  readonly palette?: readonly Pigment[];
}

/**
 * Find a recipe that mixes to approximately `targetHex`. Two-stage:
 *   1. Brute-force `trials` random sparse recipes, keep the best.
 *   2. Local-search refinement: try ±1g perturbations and add/remove pigment
 *      neighbors, accept any improvement; stop when no neighbor improves.
 *
 * Always returns SOMETHING — for impossible colors (outside the 12-pigment
 * gamut), returns the best approximation and the deltaE tells you how far off.
 */
export function findRecipeFor(
  targetHex: string,
  mixer: ColorMixer,
  options: FindRecipeOptions = {},
): RecipeMatch {
  const rng = options.rng ?? Math.random;
  const trials = options.trials ?? 1500;
  const refineSteps = options.refineSteps ?? 60;
  const maxPigments = options.maxPigments ?? 4;
  const maxGrams = options.maxGrams ?? 5;
  const palette = options.palette ?? PIGMENTS;
  const targetLab = hexToLab(targetHex);

  // Stage 1: brute force
  let best: { recipe: MixInput[]; lab: Lab; deltaE: number } | null = null;
  for (let i = 0; i < trials; i++) {
    const recipe = randomSparseRecipe(rng, maxPigments, maxGrams, palette);
    try {
      const lab = mixer.mix(recipe);
      const d = deltaE2000(targetLab, lab);
      if (best == null || d < best.deltaE) {
        best = { recipe, lab, deltaE: d };
      }
    } catch {
      // degenerate recipe (all-zero grams etc.) — skip
    }
  }
  if (best == null) {
    throw new Error('findRecipeFor: no valid recipe found in trials');
  }

  // Stage 2: local search refinement
  for (let step = 0; step < refineSteps; step++) {
    let improved = false;
    for (const candidate of neighbors(best.recipe, palette)) {
      try {
        const lab = mixer.mix(candidate);
        const d = deltaE2000(targetLab, lab);
        if (d < best.deltaE - 1e-4) {
          best = { recipe: candidate, lab, deltaE: d };
          improved = true;
          break;
        }
      } catch {
        // skip invalid neighbors
      }
    }
    if (!improved) break;
  }

  return {
    recipe: best.recipe,
    achievedHex: labToHex(best.lab),
    deltaE: best.deltaE,
  };
}

/**
 * Yields neighboring recipes for local search:
 *   - each pigment +1g
 *   - each pigment -1g (or removed if grams was 1)
 *   - each absent pigment added at 1g
 */
function* neighbors(
  recipe: readonly MixInput[],
  palette: readonly Pigment[] = PIGMENTS,
): Generator<MixInput[]> {
  for (let i = 0; i < recipe.length; i++) {
    yield recipe.map((p, j) => (j === i ? { ...p, grams: p.grams + 1 } : p));
    if (recipe[i].grams > 1) {
      yield recipe.map((p, j) => (j === i ? { ...p, grams: p.grams - 1 } : p));
    } else {
      yield recipe.filter((_, j) => j !== i);
    }
  }
  const have = new Set(recipe.map((r) => r.pigmentId));
  for (const p of palette) {
    if (!have.has(p.id)) {
      yield [...recipe, { pigmentId: p.id, grams: 1 }];
    }
  }
}
