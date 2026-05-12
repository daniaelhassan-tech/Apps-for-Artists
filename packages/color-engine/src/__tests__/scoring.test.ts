import { describe, expect, it } from 'vitest';
import { hexToLab } from '../conversions';
import { deltaE2000, score, scoreFromDeltaE } from '../scoring';

describe('deltaE2000', () => {
  it('returns 0 for identical colors', () => {
    const lab = hexToLab('#FF0000');
    expect(deltaE2000(lab, lab)).toBeCloseTo(0, 6);
  });

  it('white vs black is a large distance (well above 50)', () => {
    const d = deltaE2000(hexToLab('#FFFFFF'), hexToLab('#000000'));
    expect(d).toBeGreaterThan(50);
  });

  it('is symmetric within numerical precision', () => {
    const a = hexToLab('#FF0000');
    const b = hexToLab('#00FF00');
    expect(deltaE2000(a, b)).toBeCloseTo(deltaE2000(b, a), 10);
  });

  it('matches a published CIEDE2000 reference pair within 0.01', () => {
    // Sharma et al. 2005 reference set, pair 1:
    // Lab1 = (50.0000, 2.6772, -79.7751)
    // Lab2 = (50.0000, 0.0000, -82.7485)
    // Expected ΔE2000 = 2.0425
    const d = deltaE2000({ L: 50.0, a: 2.6772, b: -79.7751 }, { L: 50.0, a: 0.0, b: -82.7485 });
    expect(d).toBeCloseTo(2.0425, 2);
  });
});

describe('scoreFromDeltaE', () => {
  it('returns 100 at ΔE=0', () => {
    expect(scoreFromDeltaE(0)).toBeCloseTo(100, 6);
  });

  it('is monotonically non-increasing as ΔE grows', () => {
    let last = 100;
    for (const e of [1, 5, 10, 20, 50, 100, 200]) {
      const s = scoreFromDeltaE(e);
      expect(s).toBeLessThanOrEqual(last);
      last = s;
    }
  });

  it('approaches 0 for very large ΔE', () => {
    expect(scoreFromDeltaE(500)).toBeLessThan(1);
  });

  it('throws on invalid input', () => {
    expect(() => scoreFromDeltaE(-1)).toThrow();
    expect(() => scoreFromDeltaE(NaN)).toThrow();
  });
});

describe('score', () => {
  it('returns ~100 for identical colors', () => {
    const lab = hexToLab('#1F2D77');
    expect(score(lab, lab)).toBeGreaterThan(99.9);
  });

  it('returns a lower score for visibly different colors', () => {
    const target = hexToLab('#FF0000');
    const close = hexToLab('#EE0000');
    const far = hexToLab('#00FF00');
    expect(score(target, close)).toBeGreaterThan(score(target, far));
  });
});
