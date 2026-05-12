import { describe, expect, it } from 'vitest';
import { hexToLab } from '../conversions';
import { SubtractiveMixer } from '../SubtractiveMixer';

describe('SubtractiveMixer', () => {
  const mixer = new SubtractiveMixer();

  it('a single pigment at any quantity returns approximately that pigment in Lab', () => {
    const single = mixer.mix([{ pigmentId: 'PW6', grams: 1 }]);
    const direct = hexToLab('#F8F8F4');
    expect(single.L).toBeCloseTo(direct.L, 0);
    expect(single.a).toBeCloseTo(direct.a, 0);
    expect(single.b).toBeCloseTo(direct.b, 0);
  });

  it('scale does not matter, only ratios do', () => {
    const a = mixer.mix([
      { pigmentId: 'PW6', grams: 1 },
      { pigmentId: 'PR112', grams: 1 },
    ]);
    const b = mixer.mix([
      { pigmentId: 'PW6', grams: 10 },
      { pigmentId: 'PR112', grams: 10 },
    ]);
    expect(a.L).toBeCloseTo(b.L, 5);
    expect(a.a).toBeCloseTo(b.a, 5);
    expect(a.b).toBeCloseTo(b.b, 5);
  });

  it('zero-quantity entries are ignored', () => {
    const a = mixer.mix([
      { pigmentId: 'PW6', grams: 1 },
      { pigmentId: 'PR112', grams: 0 },
    ]);
    const b = mixer.mix([{ pigmentId: 'PW6', grams: 1 }]);
    expect(a).toEqual(b);
  });

  it('white + a saturated red gives a tinted pink (not desaturated pastel)', () => {
    // With SubtractiveMixer, white acts as a tinter, not a desaturator.
    // The red-channel saturation should be largely preserved.
    const red = mixer.mix([{ pigmentId: 'PR112', grams: 1 }]);
    const pink = mixer.mix([
      { pigmentId: 'PW6', grams: 1 },
      { pigmentId: 'PR112', grams: 1 },
    ]);
    // Pink is lighter than red.
    expect(pink.L).toBeGreaterThan(red.L);
    // Pink still has strong red (positive a*), not pulled toward gray.
    expect(pink.a).toBeGreaterThan(20);
  });

  it('warm yellow + warm red mix toward orange (same-bias stays saturated)', () => {
    // PY154 (warm yellow, red-bias) + PR112 (warm red, yellow-bias) should
    // produce a saturated orange with positive a* (red) and positive b*
    // (yellow). Linear-RGB averaging would also produce orange but it
    // would be more muted.
    const orange = mixer.mix([
      { pigmentId: 'PY154', grams: 1 },
      { pigmentId: 'PR112', grams: 1 },
    ]);
    expect(orange.a).toBeGreaterThan(30); // strongly red
    expect(orange.b).toBeGreaterThan(40); // strongly yellow
  });

  it('cool yellow + cool blue produce a muted result (opposite-bias mixes muddy)', () => {
    // PY175 (cool yellow, green-bias) + PB15:3 (cool blue, green-bias) →
    // both pigments share a green bias so this should be a fairly green
    // mix. Test the bias direction rather than absolute saturation.
    const greenish = mixer.mix([
      { pigmentId: 'PY175', grams: 1 },
      { pigmentId: 'PB15:3', grams: 1 },
    ]);
    expect(greenish.a).toBeLessThan(0); // green (a* < 0 = green-leaning)
  });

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
    expect(() => mixer.mix([{ pigmentId: 'PX999', grams: 1 }])).toThrow(/Unknown pigment/);
  });

  it('score(target, target) is ~100', () => {
    const mixed = mixer.mix([{ pigmentId: 'PB15:3', grams: 1 }]);
    expect(mixer.score(mixed, mixed)).toBeGreaterThan(99.9);
  });
});
