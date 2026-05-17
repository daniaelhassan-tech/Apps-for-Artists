import { describe, test, expect } from 'vitest';
import { ARCHIVED_REFERENCE_COLORS, findClosestArchivedName } from '../referenceColors.archive';

const HEX_RE = /^#[0-9A-F]{6}$/;

// Smoke-tests the archive data integrity. The archive is NOT exported from the
// package index — it's dormant data for a future paid pigment-pack feature.
// We still test it so the data stays well-formed for that future use.
describe('ARCHIVED_REFERENCE_COLORS (paid-pack archive)', () => {
  test('archive is non-empty and reasonably sized', () => {
    // Lower bound: catches accidental dataset wipe. Upper bound was 200
    // when the archive held tube-color names only; raised in stages as
    // the catalog grew (Wikipedia + W3C + standard paint-name expansion,
    // then bulk Wikipedia "Lists of colors" import). 1000 is generous
    // enough for future growth without requiring test churn for each
    // new entry.
    expect(ARCHIVED_REFERENCE_COLORS.length).toBeGreaterThanOrEqual(80);
    expect(ARCHIVED_REFERENCE_COLORS.length).toBeLessThanOrEqual(1000);
  });

  test('every entry has a well-formed uppercase hex', () => {
    for (const ref of ARCHIVED_REFERENCE_COLORS) {
      expect(ref.hex).toMatch(HEX_RE);
    }
  });

  test('names are unique', () => {
    const names = ARCHIVED_REFERENCE_COLORS.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
  });

  test('every name is a non-empty string', () => {
    for (const ref of ARCHIVED_REFERENCE_COLORS) {
      expect(typeof ref.name).toBe('string');
      expect(ref.name.length).toBeGreaterThan(0);
    }
  });

  test('every CI code (when present) matches the expected pattern', () => {
    const CI_RE = /^P[A-Za-z]+[0-9]+(:[0-9]+)?$/;
    for (const ref of ARCHIVED_REFERENCE_COLORS) {
      if (ref.ciCode) {
        expect(ref.ciCode).toMatch(CI_RE);
      }
    }
  });

  test('findClosestArchivedName returns the exact-hex name when distance=0', () => {
    const stub = (a: string, b: string) => (a === b ? 0 : 100);
    expect(findClosestArchivedName('#F8F8F4', stub, 6)).toBe('Titanium White');
  });

  test('findClosestArchivedName returns null when nothing is within threshold', () => {
    const stub = () => 999;
    expect(findClosestArchivedName('#000000', stub, 6)).toBeNull();
  });
});
