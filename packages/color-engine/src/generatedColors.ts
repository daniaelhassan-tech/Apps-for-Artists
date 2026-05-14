/**
 * Active name catalog.
 *
 * Built once from two curated sources — no procedural describeHex fill:
 *
 *   1. NAMED_RECIPES (hand-authored, 20 entries with explicit recipes).
 *      Each recipe is mixed through SubtractiveMixer to get the hex our
 *      engine actually produces for that name. This keeps the named hex
 *      consistent with what the player would mix in-game.
 *
 *   2. ARCHIVED_REFERENCE_COLORS (109 curated tube-color names with their
 *      real-paint hex). These describe what colors LOOK like, not what we
 *      can mix from the 12-pigment set. Naming the target swatch is a
 *      precision hex-distance lookup, not a buy-list — a target sitting
 *      near "Cerulean Blue Deep" deserves that label even though our 12
 *      pigments can only approximate it.
 *
 * `nameForHex` (in hints.ts) returns the closest entry by ΔE2000. Lazy-init:
 * built on first call and cached. The previous procedural describeHex
 * layer was retired because it emitted brittle, formulaic labels
 * ("cool brown", "pale cool red") that misread real colors.
 */

import { ARCHIVED_REFERENCE_COLORS, NAMED_RECIPES } from '@afa/paint-data';
import { labToHex } from './conversions';
import { SubtractiveMixer } from './SubtractiveMixer';

export interface NamedColor {
  /** Display name — poetic from NAMED_RECIPES or curated tube name from the archive. */
  readonly name: string;
  /** Hex this name refers to. */
  readonly hex: string;
}

let _cached: ReadonlyArray<NamedColor> | null = null;

/**
 * Returns the active name catalog. Cached after first call.
 */
export function getActiveNameCatalog(): ReadonlyArray<NamedColor> {
  if (_cached) return _cached;

  const mixer = new SubtractiveMixer();
  const entries: NamedColor[] = [];

  // Layer 1: NAMED_RECIPES — compute the canonical hex for each via the engine
  // so the named hex matches what the player would actually mix.
  for (const recipe of NAMED_RECIPES) {
    try {
      const lab = mixer.mix(recipe.recipe.map((p) => ({ pigmentId: p.pigmentId, grams: p.parts })));
      entries.push({ name: recipe.name, hex: labToHex(lab) });
    } catch {
      // Degenerate recipe (shouldn't happen for hand-authored data) — skip.
    }
  }

  // Layer 2: curated tube-color archive — names + reference hexes for the
  // full hue circle, used to give the on-screen target a precise label.
  for (const ref of ARCHIVED_REFERENCE_COLORS) {
    entries.push({ name: ref.name, hex: ref.hex });
  }

  _cached = entries;
  return _cached;
}

/**
 * Reset the cache. For tests only — production code never calls this.
 */
export function _resetCatalogCacheForTests(): void {
  _cached = null;
}
