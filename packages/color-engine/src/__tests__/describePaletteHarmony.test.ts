import { describe, test, expect } from 'vitest';
import { describePaletteHarmony } from '../describePaletteHarmony';
import { hexToLab } from '../conversions';
import type { Lab } from '../types';

// Helpers to build palettes by hex — easier to read and audit than raw Lab.
function lab(...hexes: string[]): Lab[] {
  return hexes.map(hexToLab);
}

describe('describePaletteHarmony', () => {
  describe('structure', () => {
    test('returns three chips in hue → value → chroma order', () => {
      const result = describePaletteHarmony(lab('#808080', '#A0A0A0'));
      expect(result.chips).toHaveLength(3);
      expect(result.chips[0].axis).toBe('hue');
      expect(result.chips[1].axis).toBe('value');
      expect(result.chips[2].axis).toBe('chroma');
    });

    test('headline ends with a period', () => {
      const result = describePaletteHarmony(lab('#808080'));
      expect(result.headline).toMatch(/\.$/);
    });

    test('throws on empty palette', () => {
      expect(() => describePaletteHarmony([])).toThrow(/non-empty/);
    });

    test('chip phrases match the canonical painter-language form (no axis labels)', () => {
      const result = describePaletteHarmony(lab('#C9302C', '#F8E1A8', '#E07B3D'));
      for (const chip of result.chips) {
        expect(chip.phrase).not.toContain(':');
        expect(chip.phrase).not.toContain(chip.axis);
      }
    });
  });

  describe('value axis', () => {
    test('narrow value range → "soft contrast"', () => {
      // Three closely-valued mid-grey to slightly-light-grey colors. L delta ~10.
      const result = describePaletteHarmony(lab('#888888', '#929292', '#9C9C9C'));
      expect(result.chips[1]).toEqual({ axis: 'value', phrase: 'soft contrast' });
    });

    test('wide value range → "wide contrast"', () => {
      // Near-black to near-white. L delta > 60.
      const result = describePaletteHarmony(lab('#101010', '#808080', '#F0F0F0'));
      expect(result.chips[1]).toEqual({ axis: 'value', phrase: 'wide contrast' });
    });
  });

  describe('chroma axis', () => {
    test('all-grey palette → "muted intensity"', () => {
      const result = describePaletteHarmony(lab('#202020', '#808080', '#E0E0E0'));
      expect(result.chips[2]).toEqual({ axis: 'chroma', phrase: 'muted intensity' });
    });

    test('saturated primaries → "bold intensity"', () => {
      // Pure red, pure blue, pure yellow — all very high chroma.
      const result = describePaletteHarmony(lab('#FF0000', '#0000FF', '#FFFF00'));
      expect(result.chips[2]).toEqual({ axis: 'chroma', phrase: 'bold intensity' });
    });
  });

  describe('hue / temperature axis', () => {
    test('warm-dominant palette (reds, oranges, yellows) → "warm tones"', () => {
      const result = describePaletteHarmony(lab('#C9302C', '#E07B3D', '#F8C95A'));
      expect(result.chips[0]).toEqual({ axis: 'hue', phrase: 'warm tones' });
    });

    test('cool-dominant palette (blues, teals) → "cool tones"', () => {
      const result = describePaletteHarmony(lab('#1F3A8A', '#2563EB', '#38B2D9'));
      expect(result.chips[0]).toEqual({ axis: 'hue', phrase: 'cool tones' });
    });

    test('balanced warm+cool palette → "balanced tones"', () => {
      // Equal-strength red and blue cancel each other in a*b* — coherence drops below threshold.
      const result = describePaletteHarmony(lab('#C9302C', '#2563EB'));
      expect(result.chips[0]).toEqual({ axis: 'hue', phrase: 'balanced tones' });
    });

    test('all-grey palette → "balanced tones" (no temperature when desaturated)', () => {
      const result = describePaletteHarmony(lab('#202020', '#808080', '#E0E0E0'));
      expect(result.chips[0]).toEqual({ axis: 'hue', phrase: 'balanced tones' });
    });
  });

  describe('headline composition — covers ≥ 8 distinct outcomes', () => {
    // Each case is a hand-picked palette that should land in a specific band combination.

    test('warm + bold + wide → "A luminous, warm palette."', () => {
      // Saturated warm colors spanning a wide value range.
      const r = describePaletteHarmony(lab('#3D0E0A', '#C9302C', '#F8C95A', '#FFFBE6'));
      expect(r.headline).toBe('A luminous, warm palette.');
    });

    test('warm + bold (narrow value) → "A warm, vibrant palette."', () => {
      // Saturated warms, all roughly mid-value.
      const r = describePaletteHarmony(lab('#C9302C', '#E07B3D', '#D44A1C'));
      expect(r.headline).toBe('A warm, vibrant palette.');
    });

    test('warm + muted + narrow → "A warm, earthy palette."', () => {
      // Low-chroma earth tones (terracotta, ochre, taupe) at similar values.
      const r = describePaletteHarmony(lab('#8B6B4F', '#A08060', '#7A6552'));
      expect(r.headline).toBe('A warm, earthy palette.');
    });

    test('cool + bold + wide → "A luminous, cool palette."', () => {
      // Saturated cools spanning dark to light.
      const r = describePaletteHarmony(lab('#0A1A4A', '#2563EB', '#7DD3FC', '#F0FAFF'));
      expect(r.headline).toBe('A luminous, cool palette.');
    });

    test('cool + bold (narrow value) → "A cool, vibrant palette."', () => {
      const r = describePaletteHarmony(lab('#2563EB', '#1E40AF', '#3B82F6'));
      expect(r.headline).toBe('A cool, vibrant palette.');
    });

    test('cool + muted + narrow → "A quiet, cool palette."', () => {
      // Low-chroma cool greys — slate, dusty blue, muted teal — at similar values.
      const r = describePaletteHarmony(lab('#5C6B7A', '#6E7C8C', '#5A6E70'));
      expect(r.headline).toBe('A quiet, cool palette.');
    });

    test('balanced + wide value → "A high-contrast palette."', () => {
      // Warm+cool offset, wide value range.
      const r = describePaletteHarmony(lab('#0A0A0A', '#C9302C', '#2563EB', '#F0F0F0'));
      expect(r.headline).toBe('A high-contrast palette.');
    });

    test('balanced + muted (narrow value) → "A quiet palette."', () => {
      // Near-neutrals at similar values — peaceful and undirected.
      const r = describePaletteHarmony(lab('#7C7C7C', '#888888', '#929292'));
      expect(r.headline).toBe('A quiet palette.');
    });
  });

  describe('determinism', () => {
    test('same input → same output', () => {
      const palette = lab('#C9302C', '#E07B3D', '#F8C95A');
      const a = describePaletteHarmony(palette);
      const b = describePaletteHarmony(palette);
      expect(a).toEqual(b);
    });

    test('single-color palette is handled without error', () => {
      const result = describePaletteHarmony(lab('#C9302C'));
      // Single color → value range is 0 → narrow.
      expect(result.chips[1]).toEqual({ axis: 'value', phrase: 'soft contrast' });
      // And produces a coherent headline.
      expect(result.headline).toMatch(/\.$/);
    });
  });
});
