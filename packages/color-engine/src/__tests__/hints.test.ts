import { describe, test, expect } from 'vitest';
import { describeHex, nameForHex, suggestHint } from '../hints';

describe('nameForHex', () => {
  test('returns the exact-match name when hex is in the reference catalog', () => {
    // Titanium White hex from REFERENCE_COLORS
    expect(nameForHex('#F8F8F4')).toBe('Titanium White');
  });

  test('returns a name when hex is very close to an entry', () => {
    // Close to Carbon Black (#0D0D0D)
    expect(nameForHex('#0F0F0F')).toBe('Carbon Black');
  });

  test('returns null when no entry is within the default ΔE 6 threshold', () => {
    // Far from any catalog entry — fluorescent saturated cyan
    expect(nameForHex('#00FFFF')).toBeNull();
  });

  test('respects custom maxDeltaE', () => {
    // Mid-grey #808080 — there's no exact match but it's reasonably close
    // to several entries. With a tight threshold (1) nothing matches; with
    // a loose threshold (20) we expect a name.
    expect(nameForHex('#808080', { maxDeltaE: 1 })).toBeNull();
    expect(nameForHex('#808080', { maxDeltaE: 20 })).not.toBeNull();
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
    // Hexes verified well inside each Lab hue-angle range.
    expect(describeHex('#9A0040')).toContain('red'); // h ≈ 10°
    expect(describeHex('#F0D000')).toContain('yellow'); // h ≈ 93°
    expect(describeHex('#00B040')).toContain('green'); // h ≈ 141°
    expect(describeHex('#1F8AB4')).toContain('blue'); // h ≈ 243° (Cerulean Blue Deep)
  });

  test('low-chroma orange-family colors describe as brown', () => {
    // h ≈ 42° (orange family), low chroma → "brown"
    expect(describeHex('#7A4030')).toContain('brown');
  });

  test('low-chroma yellow-family colors describe as olive', () => {
    // Raw Umber territory — h ≈ 56° (yellow family), low chroma → "olive"
    expect(describeHex('#6B4423')).toContain('olive');
  });

  test('returns a non-empty descriptive string', () => {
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
    // Target is bright, mixed is very dark
    const hint = suggestHint('#F0E0C0', '#332218');
    expect(hint).toMatch(/Titanium White/);
  });

  test('suggests carbon black when mixed is lighter than target', () => {
    const hint = suggestHint('#332218', '#F0E0C0');
    expect(hint).toMatch(/Carbon Black/);
  });

  test('bias-aware: going cooler suggests Phthalo Blue, not warm pigments', () => {
    // Target is bluer (lower b), mixed is yellower (higher b)
    const hint = suggestHint('#3050A0', '#A08030');
    expect(hint).toMatch(/Phthalo Blue|Phthalo Green/);
    expect(hint).not.toMatch(/Yellow Medium|Naphthol Red/);
  });

  test('bias-aware: going warmer suggests Yellow Medium / Naphthol Red', () => {
    // Target is yellower/redder, mixed is cooler
    const hint = suggestHint('#C08030', '#3050A0');
    expect(hint).toMatch(/Yellow Medium|Naphthol Red/);
  });

  test('returns a non-empty string for any moderately different pair', () => {
    const hint = suggestHint('#A0234A', '#5A3F30');
    expect(typeof hint).toBe('string');
    expect((hint as string).length).toBeGreaterThan(0);
  });
});
