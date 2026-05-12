import { describe, test, expect, beforeAll } from 'vitest';
import { describeHex, nameForHex, suggestHint } from '../hints';
import { getActiveNameCatalog } from '../generatedColors';
import { makeRng, pickRandomAchievableTarget } from '../targetGeneration';
import { SubtractiveMixer } from '../SubtractiveMixer';

const mixer = new SubtractiveMixer();

describe('getActiveNameCatalog', () => {
  beforeAll(() => {
    // Warm the cache so the first nameForHex test doesn't pay the build cost.
    getActiveNameCatalog();
  });

  test('builds a reasonably sized catalog of achievable colors', () => {
    const catalog = getActiveNameCatalog();
    expect(catalog.length).toBeGreaterThanOrEqual(50);
    expect(catalog.length).toBeLessThanOrEqual(200);
  });

  test('every entry has a well-formed hex and a non-empty name', () => {
    const HEX_RE = /^#[0-9A-F]{6}$/;
    for (const entry of getActiveNameCatalog()) {
      expect(entry.hex).toMatch(HEX_RE);
      expect(typeof entry.name).toBe('string');
      expect(entry.name.length).toBeGreaterThan(0);
    }
  });

  test('catalog includes hand-authored poetic names from NAMED_RECIPES', () => {
    const names = new Set(getActiveNameCatalog().map((c) => c.name));
    // At least a handful of the 20 hand-authored names should be present
    const poetic = ['Payne’s Grey', 'Burnt Sienna', 'Indigo', 'Viridian', 'Sap Green'];
    const present = poetic.filter((n) => names.has(n));
    expect(present.length).toBeGreaterThanOrEqual(3);
  });
});

describe('nameForHex', () => {
  test('returns a name for an achievable target hex', () => {
    // Generate a target the way the app does; it should land near an entry.
    const t = pickRandomAchievableTarget(mixer, { rng: makeRng(42) });
    const name = nameForHex(t.hex);
    expect(name).not.toBeNull();
    expect(typeof name).toBe('string');
  });

  test('returns null for a hex far outside the achievable gamut', () => {
    // Pure saturated cyan — well outside what 12 organic pigments can produce.
    expect(nameForHex('#00FFFF')).toBeNull();
  });

  test('respects custom maxDeltaE', () => {
    // With a tight threshold (0.1) nothing matches; with a loose one almost
    // everything matches.
    expect(nameForHex('#808080', { maxDeltaE: 0.1 })).toBeNull();
    expect(nameForHex('#808080', { maxDeltaE: 25 })).not.toBeNull();
  });
});

describe('describeHex', () => {
  test('near-greyscale descriptors at expected lightness bands', () => {
    expect(describeHex('#F5F5F5')).toBe('off-white');
    expect(describeHex('#BFBFBF')).toBe('pale grey');
    expect(describeHex('#808080')).toBe('mid grey');
    expect(describeHex('#4D4D4D')).toBe('charcoal');
    expect(describeHex('#101010')).toBe('near-black');
  });

  test('vivid hues land in the expected Lab family', () => {
    expect(describeHex('#9A0040')).toContain('red'); // h ≈ 10°
    expect(describeHex('#F0D000')).toContain('yellow'); // h ≈ 93°
    expect(describeHex('#00B040')).toContain('green'); // h ≈ 141°
    expect(describeHex('#1F8AB4')).toContain('blue'); // h ≈ 243°
  });

  test('low-chroma orange-family colors describe as brown', () => {
    expect(describeHex('#7A4030')).toContain('brown');
  });

  test('low-chroma yellow-family colors describe as olive', () => {
    expect(describeHex('#6B4423')).toContain('olive');
  });

  test('returns a non-empty descriptive string for any input', () => {
    const samples = ['#FFFFFF', '#000000', '#A0234A', '#0E2B60', '#FAEC1F', '#6B4423'];
    for (const h of samples) {
      const d = describeHex(h);
      expect(typeof d).toBe('string');
      expect(d.length).toBeGreaterThan(0);
    }
  });
});

describe('suggestHint', () => {
  test('returns null when mixedHex is missing', () => {
    expect(suggestHint('#A0234A', null)).toBeNull();
    expect(suggestHint('#A0234A', undefined)).toBeNull();
    expect(suggestHint('#A0234A', '')).toBeNull();
  });

  test('returns the "whisper" sentence when target ≈ mixed', () => {
    expect(suggestHint('#A0234A', '#A0234A')).toBe('A whisper from here.');
  });

  test('suggests white when mixed is darker than target', () => {
    const hint = suggestHint('#F0E0C0', '#332218');
    expect(hint).toMatch(/Titanium White/);
  });

  test('suggests carbon black when mixed is lighter than target', () => {
    const hint = suggestHint('#332218', '#F0E0C0');
    expect(hint).toMatch(/Carbon Black/);
  });

  test('bias-aware: going cooler suggests Phthalo Blue, not warm pigments', () => {
    const hint = suggestHint('#3050A0', '#A08030');
    expect(hint).toMatch(/Phthalo Blue|Phthalo Green/);
    expect(hint).not.toMatch(/Yellow Medium|Naphthol Red/);
  });

  test('bias-aware: going warmer suggests Yellow Medium / Naphthol Red', () => {
    const hint = suggestHint('#C08030', '#3050A0');
    expect(hint).toMatch(/Yellow Medium|Naphthol Red/);
  });
});
