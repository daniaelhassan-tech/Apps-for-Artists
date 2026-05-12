import { describe, expect, it } from 'vitest';
import { hexToLab } from '../conversions';
import { NaiveRGBMixer } from '../NaiveRGBMixer';

describe('NaiveRGBMixer', () => {
  const mixer = new NaiveRGBMixer();

  it('a single pigment at any quantity returns approximately that pigment in Lab', () => {
    const single = mixer.mix([{ pigmentId: 'PW6', grams: 1 }]);
    const direct = hexToLab('#F8F8F4'); // PW6 masstone in paint-data
    expect(single.L).toBeCloseTo(direct.L, 1);
    expect(single.a).toBeCloseTo(direct.a, 1);
    expect(single.b).toBeCloseTo(direct.b, 1);
  });

  it('scale does not matter, only ratios do', () => {
    const a = mixer.mix([
      { pigmentId: 'PW6', grams: 1 },
      { pigmentId: 'PR122', grams: 1 },
    ]);
    const b = mixer.mix([
      { pigmentId: 'PW6', grams: 10 },
      { pigmentId: 'PR122', grams: 10 },
    ]);
    expect(a.L).toBeCloseTo(b.L, 6);
    expect(a.a).toBeCloseTo(b.a, 6);
    expect(a.b).toBeCloseTo(b.b, 6);
  });

  it('mixing white + a colored pigment produces a lighter color (higher L) than the pigment alone', () => {
    const colored = mixer.mix([{ pigmentId: 'PR122', grams: 1 }]);
    const tinted = mixer.mix([
      { pigmentId: 'PW6', grams: 1 },
      { pigmentId: 'PR122', grams: 1 },
    ]);
    expect(tinted.L).toBeGreaterThan(colored.L);
  });

  it('zero-quantity entries are ignored', () => {
    const a = mixer.mix([
      { pigmentId: 'PW6', grams: 1 },
      { pigmentId: 'PR122', grams: 0 },
    ]);
    const b = mixer.mix([{ pigmentId: 'PW6', grams: 1 }]);
    expect(a).toEqual(b);
  });

  it('throws on empty input', () => {
    expect(() => mixer.mix([])).toThrow(/at least one input/);
  });

  it('throws when all quantities are zero', () => {
    expect(() =>
      mixer.mix([
        { pigmentId: 'PW6', grams: 0 },
        { pigmentId: 'PR122', grams: 0 },
      ]),
    ).toThrow(/greater than zero/);
  });

  it('throws on negative quantity', () => {
    expect(() => mixer.mix([{ pigmentId: 'PW6', grams: -1 }])).toThrow(/non-negative/);
  });

  it('throws on unknown pigment id', () => {
    expect(() => mixer.mix([{ pigmentId: 'PX999', grams: 1 }])).toThrow(/Unknown pigment/);
  });

  it('score(target, target) is ~100', () => {
    const mixed = mixer.mix([{ pigmentId: 'PB15:3', grams: 1 }]);
    expect(mixer.score(mixed, mixed)).toBeGreaterThan(99.9);
  });

  it('distance is 0 between identical mixes', () => {
    const a = mixer.mix([{ pigmentId: 'PB15:3', grams: 1 }]);
    const b = mixer.mix([{ pigmentId: 'PB15:3', grams: 2 }]); // same ratio
    expect(mixer.distance(a, b)).toBeCloseTo(0, 6);
  });
});
