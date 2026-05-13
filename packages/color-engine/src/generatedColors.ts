/**
 * Generated name catalog. Built lazily at first use from:
 *
 *   1. NAMED_RECIPES (hand-authored, 20 entries with explicit recipes). Each
 *      recipe is mixed through SubtractiveMixer to get its canonical hex.
 *      These provide poetic art-historical names: Burnt Sienna, Indigo,
 *      Payne's Grey, Viridian, etc.
 *
 *   2. Procedurally-generated achievable colors. We sample N random sparse
 *      recipes through pickRandomAchievableTarget, label each by
 *      describeHex ("warm indigo", "muted olive", "deep terracotta"), and
 *      deduplicate by ΔE so the catalog spans the gamut.
 *
 * Both layers are achievable from our 12 pigments BY CONSTRUCTION — each
 * entry was reached via a real mix. No tube-only colors. The reference
 * 129-tube catalog lives in paint-data/src/referenceColors.archive.ts as
 * dormant data for a future paid pigment-pack feature.
 *
 * Lazy-init: the catalog is built on first call to getActiveNameCatalog()
 * and cached. ~50ms one-time cost; subsequent calls are O(1).
 */

import { NAMED_RECIPES } from '@afa/paint-data';
import { hexToLab, labToHex } from './conversions';
import { describeHex } from './describeHex';
import { deltaE2000 } from './scoring';
import { SubtractiveMixer } from './SubtractiveMixer';
import { makeRng, pickRandomAchievableTarget } from './targetGeneration';
import type { Lab } from './types';

export interface NamedColor {
  /** Display name — poetic (from NAMED_RECIPES) or descriptive (from describeHex). */
  readonly name: string;
  /** Hex that this name refers to — guaranteed achievable from the 12 pigments. */
  readonly hex: string;
}

/** Tunables for the procedural layer. */
const PROCEDURAL_TARGET_COUNT = 150;
const PROCEDURAL_DEDUPE_DELTA_E = 4; // closer than this and we drop the duplicate
const PROCEDURAL_SEED = 20260512;

let _cached: ReadonlyArray<NamedColor> | null = null;

/**
 * Returns the active name catalog. Cached after first call.
 */
export function getActiveNameCatalog(): ReadonlyArray<NamedColor> {
  if (_cached) return _cached;

  const mixer = new SubtractiveMixer();
  const entries: NamedColor[] = [];
  const labs: Lab[] = [];

  // Layer 1: NAMED_RECIPES — compute the canonical hex for each via the engine.
  for (const recipe of NAMED_RECIPES) {
    try {
      const lab = mixer.mix(recipe.recipe.map((p) => ({ pigmentId: p.pigmentId, grams: p.parts })));
      entries.push({ name: recipe.name, hex: labToHex(lab) });
      labs.push(lab);
    } catch {
      // Degenerate recipe (shouldn't happen for hand-authored data) — skip.
    }
  }

  // Layer 2: procedural achievable colors, labeled by describeHex,
  // deduplicated against existing entries by ΔE.
  const rng = makeRng(PROCEDURAL_SEED);
  let attempts = 0;
  while (entries.length < PROCEDURAL_TARGET_COUNT && attempts < PROCEDURAL_TARGET_COUNT * 6) {
    attempts++;
    const target = pickRandomAchievableTarget(mixer, { rng });
    const lab = hexToLab(target.hex);
    let tooClose = false;
    for (const existing of labs) {
      if (deltaE2000(existing, lab) < PROCEDURAL_DEDUPE_DELTA_E) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    entries.push({ name: describeHex(target.hex), hex: target.hex });
    labs.push(lab);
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
