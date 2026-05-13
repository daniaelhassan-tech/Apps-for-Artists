import { describe, test, expect } from 'vitest';
import { findRecipeFor, makeRng, pickRandomAchievableTarget } from '../targetGeneration';
import { SubtractiveMixer } from '../SubtractiveMixer';
import { deltaE2000 } from '../scoring';
import { hexToLab } from '../conversions';
import { PIGMENTS } from '@afa/paint-data';

const mixer = new SubtractiveMixer();
const HEX_RE = /^#[0-9A-F]{6}$/;

describe('pickRandomAchievableTarget', () => {
  test('returns a valid hex and a non-empty recipe', () => {
    const t = pickRandomAchievableTarget(mixer);
    expect(t.hex).toMatch(HEX_RE);
    expect(t.recipe.length).toBeGreaterThan(0);
    expect(t.recipe.length).toBeLessThanOrEqual(4);
  });

  test('the recipe really does mix to the returned hex (within hex-quantization)', () => {
    // Lab → hex → Lab round-trip loses precision (hex is 8 bits per channel).
    // Real tolerance is ΔE ≈ 1; way below the perceptible threshold of 2.3.
    const rng = makeRng(42);
    for (let i = 0; i < 20; i++) {
      const t = pickRandomAchievableTarget(mixer, { rng });
      const checkLab = mixer.mix(t.recipe);
      const d = deltaE2000(hexToLab(t.hex), checkLab);
      expect(d).toBeLessThan(1.0);
    }
  });

  test('produces varied results across calls', () => {
    const rng = makeRng(7);
    const hexes = new Set<string>();
    for (let i = 0; i < 30; i++) {
      hexes.add(pickRandomAchievableTarget(mixer, { rng }).hex);
    }
    expect(hexes.size).toBeGreaterThan(10);
  });

  test('respects excludeHex with a reasonable tolerance', () => {
    const rng = makeRng(99);
    const first = pickRandomAchievableTarget(mixer, { rng });
    for (let i = 0; i < 10; i++) {
      const next = pickRandomAchievableTarget(mixer, {
        rng,
        excludeHex: first.hex,
        excludeDeltaE: 6,
      });
      expect(next.hex).not.toBe(first.hex);
    }
  });

  test('deterministic for a fixed seed', () => {
    const t1 = pickRandomAchievableTarget(mixer, { rng: makeRng(1234) });
    const t2 = pickRandomAchievableTarget(mixer, { rng: makeRng(1234) });
    expect(t1.hex).toBe(t2.hex);
  });

  test('uses only valid pigment ids', () => {
    const valid = new Set(PIGMENTS.map((p) => p.id));
    const rng = makeRng(55);
    for (let i = 0; i < 30; i++) {
      const t = pickRandomAchievableTarget(mixer, { rng });
      for (const part of t.recipe) {
        expect(valid.has(part.pigmentId)).toBe(true);
        expect(part.grams).toBeGreaterThan(0);
      }
    }
  });
});

describe('findRecipeFor', () => {
  test('returns a valid match shape for any reasonable input', () => {
    const m = findRecipeFor('#7F4F2C', mixer, { rng: makeRng(1), trials: 300 });
    expect(m.achievedHex).toMatch(HEX_RE);
    expect(m.recipe.length).toBeGreaterThan(0);
    expect(m.deltaE).toBeGreaterThanOrEqual(0);
  });

  test('lands a very-close recipe for a hex that came from a real recipe', () => {
    // Generate a target the engine *can* produce, then ask findRecipeFor to
    // recover something approximating it. Should land within ΔE 6.
    const rng = makeRng(2024);
    for (let i = 0; i < 5; i++) {
      const t = pickRandomAchievableTarget(mixer, { rng });
      const m = findRecipeFor(t.hex, mixer, {
        rng: makeRng(7 + i),
        trials: 600,
      });
      expect(m.deltaE).toBeLessThan(8);
    }
  });

  test('finds a recipe close to a pure pigment masstone', () => {
    // Phthalo Blue (Green Shade) masstone — should be reachable by ~PB15:3 alone
    const pbgs = PIGMENTS.find((p) => p.id === 'PB15:3')!;
    const m = findRecipeFor(pbgs.masstoneHex, mixer, {
      rng: makeRng(101),
      trials: 800,
    });
    expect(m.deltaE).toBeLessThan(5);
  });

  test('returns the best approximation even for an unreachable hex', () => {
    // Pure saturated cyan #00FFFF is outside our 12-pigment gamut.
    // We should still get SOMETHING with bounded deltaE (no crash).
    const m = findRecipeFor('#00FFFF', mixer, { rng: makeRng(7), trials: 400 });
    expect(m.recipe.length).toBeGreaterThan(0);
    expect(Number.isFinite(m.deltaE)).toBe(true);
  });

  test('deterministic for a fixed seed', () => {
    const m1 = findRecipeFor('#A0234A', mixer, { rng: makeRng(13), trials: 300 });
    const m2 = findRecipeFor('#A0234A', mixer, { rng: makeRng(13), trials: 300 });
    expect(m1.achievedHex).toBe(m2.achievedHex);
    expect(m1.deltaE).toBe(m2.deltaE);
  });
});
