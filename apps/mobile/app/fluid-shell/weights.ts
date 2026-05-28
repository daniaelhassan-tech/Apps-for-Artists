/*
 * Per-pigment weight tracking for the fluid-shell game.
 *
 * As the player paints in "add" mode, the gesture handler accumulates a
 * per-pigment weight equal to the total normalized stroke length deposited
 * for that pigment. Those weights feed two consumers:
 *
 *   1. The SubtractiveMixer, via toMixInput() — pigments below the recipe
 *      threshold are still included so accidental dabs honestly affect the
 *      score the player sees.
 *
 *   2. The "your recipe" display, via toDisplayRecipe() — reduced to small
 *      integer parts ("1 part X : 3 parts Y"), pigments below the recipe
 *      threshold are dropped so a stray dab doesn't clutter the recipe.
 */

import type { MixInput } from '@afa/color-engine';

/**
 * Pigments contributing below this fraction of total weight are excluded
 * from the displayed recipe. They DO remain in the mixer input so the
 * player's score reflects everything they painted.
 *
 * Set to 0 — surface every pigment the player touched, even a tiny dab,
 * so "YOUR MIX" matches their actual moves. Earlier 5% threshold was
 * dropping short strokes from the display.
 */
const RECIPE_THRESHOLD = 0;

const DEFAULT_MAX_PARTS = 10;

export type Weights = Map<string, number>;

export function accumulate(weights: Weights, pigmentId: string, segmentLength: number): void {
  if (!(segmentLength > 0)) return;
  weights.set(pigmentId, (weights.get(pigmentId) ?? 0) + segmentLength);
}

export function toMixInput(weights: Weights): MixInput[] {
  const result: MixInput[] = [];
  for (const [pigmentId, grams] of weights) {
    if (grams > 0) result.push({ pigmentId, grams });
  }
  return result;
}

export type RecipePart = { pigmentId: string; parts: number };

export function toDisplayRecipe(weights: Weights, opts: { maxParts?: number } = {}): RecipePart[] {
  const maxParts = opts.maxParts ?? DEFAULT_MAX_PARTS;

  let total = 0;
  for (const w of weights.values()) total += w;
  if (total <= 0) return [];

  const kept: Array<{ pigmentId: string; weight: number }> = [];
  for (const [pigmentId, weight] of weights) {
    if (weight / total >= RECIPE_THRESHOLD) kept.push({ pigmentId, weight });
  }
  if (kept.length === 0) return [];

  const minWeight = kept.reduce((m, k) => Math.min(m, k.weight), Infinity);
  let parts = kept.map((k) => ({
    pigmentId: k.pigmentId,
    parts: Math.max(1, Math.round(k.weight / minWeight)),
  }));

  let sum = parts.reduce((s, p) => s + p.parts, 0);
  if (sum > maxParts) {
    const scale = maxParts / sum;
    parts = parts.map((p) => ({
      pigmentId: p.pigmentId,
      parts: Math.max(1, Math.round(p.parts * scale)),
    }));
    sum = parts.reduce((s, p) => s + p.parts, 0);
    // Final safety pass: if rounding still leaves us over, trim the largest.
    while (sum > maxParts) {
      const idx = parts.reduce((best, p, i) => (p.parts > parts[best].parts ? i : best), 0);
      if (parts[idx].parts <= 1) break;
      parts[idx] = { pigmentId: parts[idx].pigmentId, parts: parts[idx].parts - 1 };
      sum--;
    }
  }

  parts.sort((a, b) => b.parts - a.parts);
  return parts;
}

/**
 * Reduce an explicit recipe (e.g., target.recipe) to the same small-integer
 * "parts" form used by toDisplayRecipe, so the two columns of the recipe
 * overlay render consistently.
 */
export function reduceRecipeToParts(
  recipe: ReadonlyArray<{ pigmentId: string; grams: number }>,
  opts: { maxParts?: number } = {},
): RecipePart[] {
  const weights: Weights = new Map();
  for (const part of recipe) {
    if (part.grams > 0) weights.set(part.pigmentId, part.grams);
  }
  return toDisplayRecipe(weights, opts);
}
