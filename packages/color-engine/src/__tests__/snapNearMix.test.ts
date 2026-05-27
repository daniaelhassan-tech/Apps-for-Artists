import { describe, test, expect } from 'vitest';
import { PIGMENTS } from '@afa/paint-data';
import { snapNearMix } from '../snapNearMix';
import { SubtractiveMixer } from '../SubtractiveMixer';
import { hexToLab } from '../conversions';
import { deltaE2000 } from '../scoring';
import { makeRng } from '../targetGeneration';

const mixer = new SubtractiveMixer();

// A few pigment subsets to test range restriction.
const FULL_PIGMENTS = PIGMENTS;
const MONO_PIGMENTS = PIGMENTS.filter((p) => ['PB29', 'PBk7', 'PW6'].includes(p.id));

describe('snapNearMix', () => {
  test('in-range target → snaps with low ΔE and a valid recipe', () => {
    // Mid-grey is reachable from any pigment set that includes black + white,
    // and from the full set via many recipes.
    const target = hexToLab('#808080');
    const result = snapNearMix(target, {
      mixer,
      pigments: FULL_PIGMENTS,
      maxDeltaE: 8,
      rng: makeRng(1),
    });
    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.recipe.length).toBeGreaterThan(0);
    expect(result.deltaE).toBeLessThan(8);
  });

  test('returns null when target is unreachable within maxDeltaE', () => {
    // A neon-saturated pure-green with no real-pigment equivalent, snapped against
    // a restrictive monochrome (ultramarine + black + white) set under a
    // tight maxDeltaE bound — should be unreachable.
    const target = hexToLab('#00FF00'); // saturated green, unreachable from blue/black/white
    const result = snapNearMix(target, {
      mixer,
      pigments: MONO_PIGMENTS,
      maxDeltaE: 5,
      rng: makeRng(2),
    });
    expect(result).toBeNull();
  });

  test('respects pigment restriction — recipes only use supplied pigments', () => {
    const target = hexToLab('#5B6D8F');
    const allowedIds = new Set(MONO_PIGMENTS.map((p) => p.id));
    const result = snapNearMix(target, {
      mixer,
      pigments: MONO_PIGMENTS,
      maxDeltaE: 25, // generous so we get a result even if approximation is rough
      rng: makeRng(3),
    });
    expect(result).not.toBeNull();
    if (!result) return;
    for (const part of result.recipe) {
      expect(allowedIds.has(part.pigmentId)).toBe(true);
    }
  });

  test('snapped Lab actually corresponds to the recipe (within hex-quantization)', () => {
    const target = hexToLab('#A07050');
    const result = snapNearMix(target, {
      mixer,
      pigments: FULL_PIGMENTS,
      maxDeltaE: 12,
      rng: makeRng(4),
    });
    expect(result).not.toBeNull();
    if (!result) return;
    // Re-mixing the recipe should land near `snapped`. Hex round-trip in
    // snapNearMix (Lab→hex→Lab) loses some precision; tolerate ΔE ≈ 1.
    const remixed = mixer.mix(result.recipe);
    expect(deltaE2000(result.snapped, remixed)).toBeLessThan(1.5);
  });

  test('default maxDeltaE rejects clearly-unreachable targets without requiring caller config', () => {
    // No explicit maxDeltaE — defaults to 8. A saturated neon with the mono
    // set should still come back null.
    const target = hexToLab('#FF00FF');
    const result = snapNearMix(target, {
      mixer,
      pigments: MONO_PIGMENTS,
      rng: makeRng(5),
    });
    expect(result).toBeNull();
  });
});
