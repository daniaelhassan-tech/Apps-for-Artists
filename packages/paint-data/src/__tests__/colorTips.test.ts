import { describe, test, expect } from 'vitest';
import { COLOR_TIPS } from '../colorTips';

describe('COLOR_TIPS', () => {
  test('catalog is non-empty', () => {
    expect(COLOR_TIPS.length).toBeGreaterThan(0);
  });

  test('every entry is a non-empty string', () => {
    for (const tip of COLOR_TIPS) {
      expect(typeof tip).toBe('string');
      expect(tip.length).toBeGreaterThan(0);
    }
  });

  test('every tip is reasonably short (under 200 chars)', () => {
    for (const tip of COLOR_TIPS) {
      expect(tip.length).toBeLessThan(200);
    }
  });

  test('tips are unique', () => {
    expect(new Set(COLOR_TIPS).size).toBe(COLOR_TIPS.length);
  });
});
