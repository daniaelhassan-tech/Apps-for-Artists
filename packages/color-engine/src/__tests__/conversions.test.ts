import { describe, expect, it } from 'vitest';
import { hexToLab, hexToRgb, labToHex, linearToSrgb, rgbToHex, srgbToLinear } from '../conversions';

describe('hexToRgb', () => {
  it('parses common hex values', () => {
    expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#ffffff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#FF0000')).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb('#00ff00')).toEqual({ r: 0, g: 255, b: 0 });
    expect(hexToRgb('#0000ff')).toEqual({ r: 0, g: 0, b: 255 });
  });

  it('throws on invalid hex', () => {
    expect(() => hexToRgb('red')).toThrow(/Invalid hex/);
    expect(() => hexToRgb('#FF')).toThrow(/Invalid hex/);
    expect(() => hexToRgb('#GGGGGG')).toThrow(/Invalid hex/);
  });
});

describe('sRGB ↔ linear round-trip', () => {
  it('round-trips within 1 unit for many sample values', () => {
    for (const sample of [0, 1, 17, 64, 128, 200, 254, 255]) {
      const linear = srgbToLinear({ r: sample, g: sample, b: sample });
      const back = linearToSrgb(linear);
      expect(Math.abs(back.r - sample)).toBeLessThanOrEqual(1);
    }
  });
});

describe('rgbToHex', () => {
  it('formats common values', () => {
    expect(rgbToHex({ r: 0, g: 0, b: 0 })).toBe('#000000');
    expect(rgbToHex({ r: 255, g: 255, b: 255 })).toBe('#FFFFFF');
    expect(rgbToHex({ r: 255, g: 0, b: 0 })).toBe('#FF0000');
  });

  it('clamps out-of-range channels', () => {
    expect(rgbToHex({ r: -10, g: 999, b: 128.7 })).toBe('#00FF81');
  });
});

describe('hex ↔ Lab round-trip', () => {
  it('produces near-identical hex after a round-trip through Lab for several colors', () => {
    for (const hex of [
      '#000000',
      '#FFFFFF',
      '#FF0000',
      '#00FF00',
      '#0000FF',
      '#A0234A',
      '#0E2B60',
    ]) {
      const lab = hexToLab(hex);
      const back = labToHex(lab);
      // Channel-wise tolerance of ±2 (out of 255) is plenty: sRGB has only
      // 256 quantization steps so round-trip can't be bit-exact.
      const orig = hexToRgb(hex);
      const final = hexToRgb(back);
      expect(Math.abs(final.r - orig.r)).toBeLessThanOrEqual(2);
      expect(Math.abs(final.g - orig.g)).toBeLessThanOrEqual(2);
      expect(Math.abs(final.b - orig.b)).toBeLessThanOrEqual(2);
    }
  });
});

describe('hexToLab', () => {
  it('white is approximately L=100, a=0, b=0', () => {
    const lab = hexToLab('#FFFFFF');
    expect(lab.L).toBeCloseTo(100, 1);
    expect(Math.abs(lab.a)).toBeLessThan(0.5);
    expect(Math.abs(lab.b)).toBeLessThan(0.5);
  });

  it('black is approximately L=0', () => {
    const lab = hexToLab('#000000');
    expect(lab.L).toBeCloseTo(0, 1);
  });

  it('mid-gray is approximately L=53.4 (sRGB 128)', () => {
    // sRGB 128 → linear ≈ 0.2159 → Y=0.2159 → L≈53.4
    const lab = hexToLab('#808080');
    expect(lab.L).toBeGreaterThan(53);
    expect(lab.L).toBeLessThan(54);
  });
});
