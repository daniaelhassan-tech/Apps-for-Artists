import { describe, test, expect } from 'vitest';
import { REFERENCE_COLORS, findClosestReferenceName } from '../referenceColors';

const HEX_RE = /^#[0-9A-F]{6}$/;

describe('REFERENCE_COLORS', () => {
  test('catalog is non-empty and reasonably sized', () => {
    expect(REFERENCE_COLORS.length).toBeGreaterThanOrEqual(80);
    expect(REFERENCE_COLORS.length).toBeLessThanOrEqual(200);
  });

  test('every entry has a well-formed uppercase hex', () => {
    for (const ref of REFERENCE_COLORS) {
      expect(ref.hex).toMatch(HEX_RE);
    }
  });

  test('names are unique', () => {
    const names = REFERENCE_COLORS.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
  });

  test('every name is a non-empty string', () => {
    for (const ref of REFERENCE_COLORS) {
      expect(typeof ref.name).toBe('string');
      expect(ref.name.length).toBeGreaterThan(0);
    }
  });

  test('every CI code (when present) matches the expected pattern', () => {
    const CI_RE = /^P[A-Za-z]+[0-9]+(:[0-9]+)?$/;
    for (const ref of REFERENCE_COLORS) {
      if (ref.ciCode) {
        expect(ref.ciCode).toMatch(CI_RE);
      }
    }
  });

  test('findClosestReferenceName returns the exact-hex name when distance=0', () => {
    const stub = (a: string, b: string) => (a === b ? 0 : 100);
    expect(findClosestReferenceName('#F8F8F4', stub, 6)).toBe('Titanium White');
  });

  test('findClosestReferenceName returns null when nothing is within threshold', () => {
    const stub = () => 999;
    expect(findClosestReferenceName('#000000', stub, 6)).toBeNull();
  });

  test('findClosestReferenceName picks the smallest distance', () => {
    // Stub treats #AAAAAA as ΔE 2 from "Neutral Gray N6" (#A4A4A4),
    // ΔE 5 from "Carbon Black", and ΔE 100 from everything else.
    const stub = (a: string, _b: string) => {
      if (a === '#A4A4A4') return 2;
      if (a === '#0D0D0D') return 5;
      return 100;
    };
    expect(findClosestReferenceName('#AAAAAA', stub, 6)).toBe('Neutral Gray N6');
  });
});
