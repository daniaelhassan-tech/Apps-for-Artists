/*
 * Tests for colorMatchStateForTarget — the engine helper that builds a
 * fresh ColorMatchState centered on a caller-supplied target. Used by
 * initialColorMatchState (seeded path) and by photo-paint-game's per-card
 * driver (external-target path).
 *
 * The matching type-level coverage for ColorMatchScreen's externalTarget
 * prop lives next door in colorMatchScreenProps.types.test.ts.
 */

import { describe, expect, it } from 'vitest';
import type { RandomTarget } from '@afa/color-engine';

import {
  addDollopStamp,
  beginMix,
  colorMatchStateForTarget,
  finalizeMix,
  initialColorMatchState,
} from '../engine';

const FAKE_TARGET: RandomTarget = {
  hex: '#A07050',
  recipe: [
    { pigmentId: 'PR112', grams: 2 },
    { pigmentId: 'PBr7', grams: 1 },
  ],
};

describe('colorMatchStateForTarget — fresh state', () => {
  it('returns a placing-phase state centered on the supplied target', () => {
    const s = colorMatchStateForTarget(FAKE_TARGET);
    expect(s.target).toBe(FAKE_TARGET);
    expect(s.phase).toBe('placing');
    expect(s.dollops).toEqual([]);
    expect(s.swatchedHex).toBeNull();
    expect(s.swatchedScore).toBeNull();
    expect(s.hint).toBeNull();
    expect(s.showRecipe).toBe(false);
  });

  it('cumulative stats default to zero / null when no prev is supplied', () => {
    const s = colorMatchStateForTarget(FAKE_TARGET);
    expect(s.mixesCompleted).toBe(0);
    expect(s.lastZenIndex).toBeNull();
  });
});

describe('colorMatchStateForTarget — carries cumulative stats from prev', () => {
  it('mixesCompleted from prev is preserved', () => {
    const prev = colorMatchStateForTarget(FAKE_TARGET);
    const withStats = { ...prev, mixesCompleted: 7, lastZenIndex: 2 };
    const next = colorMatchStateForTarget(FAKE_TARGET, withStats);
    expect(next.mixesCompleted).toBe(7);
    expect(next.lastZenIndex).toBe(2);
  });

  it('but transient phase state is reset (dollops, swatched, hint)', () => {
    const dirty = {
      ...colorMatchStateForTarget(FAKE_TARGET),
      phase: 'revealed' as const,
      dollops: [{ pigmentId: 'PR112', stamps: 3 }],
      swatchedHex: '#FF0000',
      swatchedScore: 87,
      hint: 'previous hint',
      showRecipe: true,
      mixesCompleted: 4,
    };
    const next = colorMatchStateForTarget(FAKE_TARGET, dirty);
    expect(next.phase).toBe('placing');
    expect(next.dollops).toEqual([]);
    expect(next.swatchedHex).toBeNull();
    expect(next.swatchedScore).toBeNull();
    expect(next.hint).toBeNull();
    expect(next.showRecipe).toBe(false);
    // But the persistent counter survives.
    expect(next.mixesCompleted).toBe(4);
  });
});

describe('initialColorMatchState — built on top of colorMatchStateForTarget', () => {
  it('produces the same shape as colorMatchStateForTarget (just with a random target)', () => {
    const seeded = initialColorMatchState(42);
    expect(seeded.phase).toBe('placing');
    expect(seeded.dollops).toEqual([]);
    expect(seeded.mixesCompleted).toBe(0);
    expect(seeded.lastZenIndex).toBeNull();
    // Refactor-safety: this is the same shape colorMatchStateForTarget returns.
    const fromTarget = colorMatchStateForTarget(seeded.target);
    expect(fromTarget).toEqual(seeded);
  });

  it('seeded behavior is unchanged across reasonable seeds', () => {
    // Smoke check that the seeded entrypoint still produces valid targets.
    const seeds = [1, 7, 42, 1024];
    for (const seed of seeds) {
      const s = initialColorMatchState(seed);
      expect(s.target.hex).toMatch(/^#[0-9A-F]{6}$/i);
      expect(s.target.recipe.length).toBeGreaterThan(0);
    }
  });
});

describe('engine flow with an externally-supplied target', () => {
  // Mirrors how photo-paint-game will drive a card: supply target, add
  // dollops, mix, finalize. The engine shouldn't care that the target
  // came from outside the seeded path.
  it('a full placing → mixing → revealed flow works with a caller-supplied target', () => {
    let s = colorMatchStateForTarget(FAKE_TARGET);
    s = addDollopStamp(s, 'PR112');
    s = addDollopStamp(s, 'PBr7');
    s = beginMix(s);
    expect(s.phase).toBe('mixing');
    s = finalizeMix(s);
    expect(s.phase).toBe('revealed');
    expect(s.swatchedHex).not.toBeNull();
    expect(s.mixesCompleted).toBe(1);
  });
});
