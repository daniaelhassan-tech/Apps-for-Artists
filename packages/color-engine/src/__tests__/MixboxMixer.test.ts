import { describe, expect, it } from 'vitest';
import { MixboxMixer } from '../MixboxMixer';
import { deltaE2000 } from '../scoring';
import type { Lab, MixInput } from '../types';

const mixer = new MixboxMixer();

// ---- helpers -----------------------------------------------------------

function dE(a: Lab, b: Lab): number {
  return deltaE2000(a, b);
}

function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [xs.slice()];
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i++) {
    const rest = xs.slice(0, i).concat(xs.slice(i + 1));
    for (const p of permutations(rest)) out.push([xs[i]!, ...p]);
  }
  return out;
}

// Deterministic LCG so the random-pair test is reproducible.
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

// ---- 1. Identity -------------------------------------------------------

describe('MixboxMixer — identity', () => {
  it('PW6 alone returns near-white in Lab (L>95, |a|<2, |b|<5)', () => {
    const lab = mixer.mix([{ pigmentId: 'PW6', grams: 1 }]);
    expect(lab.L).toBeGreaterThan(95);
    expect(Math.abs(lab.a)).toBeLessThan(2);
    expect(Math.abs(lab.b)).toBeLessThan(5);
  });
});

// ---- 2. Phthalo tint must brighten -------------------------------------

describe('MixboxMixer — phthalo tint brightens', () => {
  it('3g PW6 + 1g PB15:3 → L ∈ [60,75] and b ∈ [-45,-25]', () => {
    const lab = mixer.mix([
      { pigmentId: 'PW6', grams: 3 },
      { pigmentId: 'PB15:3', grams: 1 },
    ]);
    expect(lab.L).toBeGreaterThanOrEqual(60);
    expect(lab.L).toBeLessThanOrEqual(75);
    expect(lab.b).toBeGreaterThanOrEqual(-45);
    expect(lab.b).toBeLessThanOrEqual(-25);
  });
});

// ---- 3. Yellow + blue → green ------------------------------------------

describe('MixboxMixer — yellow + blue gives a green', () => {
  it('1g PY175 + 1g PB15:3 → a ∈ [-50,-15] and L ∈ [50,70]', () => {
    const lab = mixer.mix([
      { pigmentId: 'PY175', grams: 1 },
      { pigmentId: 'PB15:3', grams: 1 },
    ]);
    expect(lab.a).toBeGreaterThanOrEqual(-50);
    expect(lab.a).toBeLessThanOrEqual(-15);
    expect(lab.L).toBeGreaterThanOrEqual(50);
    expect(lab.L).toBeLessThanOrEqual(70);
  });
});

// ---- 4. Complement darkens ---------------------------------------------

describe('MixboxMixer — complement darkens', () => {
  it('1g PR122 + 1g PG7 → L < 35', () => {
    const lab = mixer.mix([
      { pigmentId: 'PR122', grams: 1 },
      { pigmentId: 'PG7', grams: 1 },
    ]);
    expect(lab.L).toBeLessThan(35);
  });
});

// ---- 5. Order invariance -----------------------------------------------

describe('MixboxMixer — order invariance', () => {
  it('all permutations of a 3-pigment mix are within ΔE < 0.5 of each other', () => {
    const inputs: MixInput[] = [
      { pigmentId: 'PR112', grams: 2 },
      { pigmentId: 'PBr7', grams: 1 },
      { pigmentId: 'PW6:1', grams: 1 },
    ];
    const labs = permutations(inputs).map((p) => mixer.mix(p));
    const base = labs[0]!;
    for (const lab of labs) {
      expect(dE(base, lab)).toBeLessThan(0.5);
    }
  });
});

// ---- 6. Scale invariance -----------------------------------------------

describe('MixboxMixer — scale invariance', () => {
  it('doubling all grams returns Lab within ΔE < 0.5', () => {
    const a = mixer.mix([
      { pigmentId: 'PW6', grams: 3 },
      { pigmentId: 'PB15:3', grams: 1 },
    ]);
    const b = mixer.mix([
      { pigmentId: 'PW6', grams: 6 },
      { pigmentId: 'PB15:3', grams: 2 },
    ]);
    expect(dE(a, b)).toBeLessThan(0.5);
  });

  it('tripling all grams returns Lab within ΔE < 0.5', () => {
    const a = mixer.mix([
      { pigmentId: 'PY175', grams: 1 },
      { pigmentId: 'PB15:3', grams: 1 },
    ]);
    const b = mixer.mix([
      { pigmentId: 'PY175', grams: 3 },
      { pigmentId: 'PB15:3', grams: 3 },
    ]);
    expect(dE(a, b)).toBeLessThan(0.5);
  });
});

// ---- 7. Score bounds ---------------------------------------------------

describe('MixboxMixer — score bounds', () => {
  it('score(target, target) === 100 (within float epsilon)', () => {
    const target = mixer.mix([{ pigmentId: 'PB15:3', grams: 1 }]);
    expect(mixer.score(target, target)).toBeCloseTo(100, 10);
  });

  it('score is in [0, 100] for 100 random pigment pairs', () => {
    const rng = lcg(1234567);
    const ids = [
      'PY175',
      'PY154',
      'PR112',
      'PR122',
      'PB15:0',
      'PB15:3',
      'PG7',
      'PG36',
      'PBr7',
      'PW6:1',
      'PBk7',
      'PW6',
    ];
    for (let i = 0; i < 100; i++) {
      const id1 = ids[Math.floor(rng() * ids.length)]!;
      const id2 = ids[Math.floor(rng() * ids.length)]!;
      const g1 = rng() * 5 + 0.1;
      const g2 = rng() * 5 + 0.1;
      const target = mixer.mix([{ pigmentId: id1, grams: g1 }]);
      const mixed = mixer.mix([
        { pigmentId: id1, grams: g1 },
        { pigmentId: id2, grams: g2 },
      ]);
      const s = mixer.score(target, mixed);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(100);
    }
  });
});

// ---- 8. ΔE monotonicity ------------------------------------------------

describe('MixboxMixer — ΔE monotonicity with hue separation', () => {
  it('ΔE2000 from yellow grows monotonically as the partner moves yellow→red→magenta→blue', () => {
    // Sequence chosen to be strictly monotone in mixbox's actual hue distance
    // (empirically verified): PY154 (warm yellow) → PR112 (warm red) → PR122
    // (quinacridone magenta) → PB15:0 (ultramarine). PB15:3 (mixbox phthalo
    // blue) is intentionally excluded — mixbox's phthalo blue masstone has
    // lower chroma than ultramarine and is closer to yellow in ΔE2000 than
    // ultramarine, which would break monotonicity through no fault of hue
    // separation.
    const yellow = mixer.mix([{ pigmentId: 'PY175', grams: 1 }]);
    const sequence = ['PY154', 'PR112', 'PR122', 'PB15:0'];
    const distances = sequence.map((id) => dE(yellow, mixer.mix([{ pigmentId: id, grams: 1 }])));
    for (let i = 1; i < distances.length; i++) {
      expect(distances[i]!).toBeGreaterThan(distances[i - 1]!);
    }
  });
});

// ---- 9. Snapshot the 6 audit cases (relaxed tolerances) ----------------

describe('MixboxMixer — 6 audit-case snapshots (real-world tolerances)', () => {
  it('Case 1: PY154 + PR112 (1:1) → saturated orange (a>30, b>30, L 50-75)', () => {
    const lab = mixer.mix([
      { pigmentId: 'PY154', grams: 1 },
      { pigmentId: 'PR112', grams: 1 },
    ]);
    expect(lab.a).toBeGreaterThan(30);
    expect(lab.b).toBeGreaterThan(30);
    expect(lab.L).toBeGreaterThanOrEqual(50);
    expect(lab.L).toBeLessThanOrEqual(75);
  });

  it('Case 2: PY175 + PB15:3 (1:1) → bright green (a in [-50,-15], L in [50,70])', () => {
    const lab = mixer.mix([
      { pigmentId: 'PY175', grams: 1 },
      { pigmentId: 'PB15:3', grams: 1 },
    ]);
    expect(lab.a).toBeGreaterThanOrEqual(-50);
    expect(lab.a).toBeLessThanOrEqual(-15);
    expect(lab.L).toBeGreaterThanOrEqual(50);
    expect(lab.L).toBeLessThanOrEqual(70);
  });

  it('Case 3: PR122 + PG7 (1:1) → dark near-neutral (L in [10,35], |a|<25, |b|<25)', () => {
    const lab = mixer.mix([
      { pigmentId: 'PR122', grams: 1 },
      { pigmentId: 'PG7', grams: 1 },
    ]);
    expect(lab.L).toBeGreaterThanOrEqual(10);
    expect(lab.L).toBeLessThanOrEqual(35);
    expect(Math.abs(lab.a)).toBeLessThan(25);
    expect(Math.abs(lab.b)).toBeLessThan(25);
  });

  it('Case 4: PW6 3 + PB15:3 1 → bright sky-cyan (L in [60,75], b in [-45,-25])', () => {
    const lab = mixer.mix([
      { pigmentId: 'PW6', grams: 3 },
      { pigmentId: 'PB15:3', grams: 1 },
    ]);
    expect(lab.L).toBeGreaterThanOrEqual(60);
    expect(lab.L).toBeLessThanOrEqual(75);
    expect(lab.b).toBeGreaterThanOrEqual(-45);
    expect(lab.b).toBeLessThanOrEqual(-25);
  });

  it('Case 5: PR112 2 + PBr7 1 + PW6:1 1 → warm terracotta (a>15, b>15, L 35-65)', () => {
    const lab = mixer.mix([
      { pigmentId: 'PR112', grams: 2 },
      { pigmentId: 'PBr7', grams: 1 },
      { pigmentId: 'PW6:1', grams: 1 },
    ]);
    expect(lab.a).toBeGreaterThan(15);
    expect(lab.b).toBeGreaterThan(15);
    expect(lab.L).toBeGreaterThanOrEqual(35);
    expect(lab.L).toBeLessThanOrEqual(65);
  });

  it('Case 6: PBk7 1 + PW6 4 → neutral mid-gray (L in [40,70], |a|<5, |b|<5)', () => {
    const lab = mixer.mix([
      { pigmentId: 'PBk7', grams: 1 },
      { pigmentId: 'PW6', grams: 4 },
    ]);
    expect(lab.L).toBeGreaterThanOrEqual(40);
    expect(lab.L).toBeLessThanOrEqual(70);
    expect(Math.abs(lab.a)).toBeLessThan(5);
    expect(Math.abs(lab.b)).toBeLessThan(5);
  });
});

// ---- Validation guards (consistency with other mixers) ----------------

describe('MixboxMixer — input validation', () => {
  it('throws on empty input', () => {
    expect(() => mixer.mix([])).toThrow(/at least one input/);
  });

  it('throws when all quantities are zero', () => {
    expect(() =>
      mixer.mix([
        { pigmentId: 'PW6', grams: 0 },
        { pigmentId: 'PR112', grams: 0 },
      ]),
    ).toThrow(/greater than zero/);
  });

  it('throws on negative quantity', () => {
    expect(() => mixer.mix([{ pigmentId: 'PW6', grams: -1 }])).toThrow(/non-negative/);
  });

  it('throws on unknown pigment id', () => {
    expect(() => mixer.mix([{ pigmentId: 'PX999', grams: 1 }])).toThrow(/No mixbox mapping/);
  });

  it('zero-quantity entries are ignored', () => {
    const a = mixer.mix([
      { pigmentId: 'PW6', grams: 1 },
      { pigmentId: 'PR112', grams: 0 },
    ]);
    const b = mixer.mix([{ pigmentId: 'PW6', grams: 1 }]);
    expect(a).toEqual(b);
  });
});
