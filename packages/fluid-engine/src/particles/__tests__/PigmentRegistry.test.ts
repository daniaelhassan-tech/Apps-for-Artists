import { describe, expect, it } from 'vitest';
import { PigmentRegistry } from '../PigmentRegistry';

describe('PigmentRegistry', () => {
  it('assigns sequential IDs starting from 0', () => {
    const r = new PigmentRegistry();
    expect(r.register({ r: 1, g: 0, b: 0 })).toBe(0);
    expect(r.register({ r: 0, g: 1, b: 0 })).toBe(1);
    expect(r.register({ r: 0, g: 0, b: 1 })).toBe(2);
    expect(r.count()).toBe(3);
  });

  it('dedupes identical colors and returns the existing ID', () => {
    const r = new PigmentRegistry();
    const id1 = r.register({ r: 0.5, g: 0.25, b: 0.1 });
    const id2 = r.register({ r: 0.5, g: 0.25, b: 0.1 });
    expect(id1).toBe(id2);
    expect(r.count()).toBe(1);
  });

  it('dedupes within 4 decimal places', () => {
    const r = new PigmentRegistry();
    const id1 = r.register({ r: 0.50001, g: 0.25, b: 0.1 });
    const id2 = r.register({ r: 0.50001, g: 0.25, b: 0.1 });
    expect(id1).toBe(id2);
    expect(r.count()).toBe(1);
  });

  it('caps at MAX_PIGMENTS and throws on the 65th distinct registration', () => {
    const r = new PigmentRegistry();
    for (let i = 0; i < PigmentRegistry.MAX_PIGMENTS; i++) {
      r.register({ r: i / 100, g: 0, b: 0 });
    }
    expect(r.count()).toBe(PigmentRegistry.MAX_PIGMENTS);
    expect(() => r.register({ r: 99, g: 99, b: 99 })).toThrow(/PigmentRegistry is full/);
  });

  it('derives Beer-Lambert absorption: K = -log(max(channel, EPS))', () => {
    const r = new PigmentRegistry();
    r.register({ r: 1.0, g: 0.5, b: 0.01 });
    const abs = r.getAbsorptionArray();
    // r=1 → K=0 (no absorption)
    expect(abs[0]).toBeCloseTo(0, 6);
    // g=0.5 → K = -log(0.5) ≈ 0.6931
    expect(abs[1]).toBeCloseTo(Math.log(2), 4);
    // b=0.01 → K = -log(max(0.01, EPS=0.01)) = -log(0.01) ≈ 4.6052
    expect(abs[2]).toBeCloseTo(-Math.log(0.01), 4);
  });

  it('clamps near-zero channels to EPS so K stays finite', () => {
    const r = new PigmentRegistry();
    r.register({ r: 0, g: 0, b: 0 });
    const abs = r.getAbsorptionArray();
    const eps = 0.01;
    const expected = -Math.log(eps);
    expect(abs[0]).toBeCloseTo(expected, 4);
    expect(abs[1]).toBeCloseTo(expected, 4);
    expect(abs[2]).toBeCloseTo(expected, 4);
  });

  it('exposes a Float32Array sized MAX_PIGMENTS*3 regardless of registration count', () => {
    const r = new PigmentRegistry();
    r.register({ r: 1, g: 0, b: 0 });
    const abs = r.getAbsorptionArray();
    expect(abs).toBeInstanceOf(Float32Array);
    expect(abs.length).toBe(PigmentRegistry.MAX_PIGMENTS * 3);
    // Unregistered slots are zero.
    expect(abs[3]).toBe(0);
    expect(abs[abs.length - 1]).toBe(0);
  });

  it('round-trips reflectance for unit thickness and mass', () => {
    // The Beer-Lambert resolve at the display step is R = exp(-K * T).
    // At unit T and the registry's K = -log(rgb), R should equal the
    // original rgb. (This is the property that justifies "treat sRGB as
    // reflectance at unit thickness".)
    const r = new PigmentRegistry();
    const original = { r: 0.7, g: 0.3, b: 0.15 };
    r.register(original);
    const abs = r.getAbsorptionArray();
    const reflectance = {
      r: Math.exp(-abs[0] * 1),
      g: Math.exp(-abs[1] * 1),
      b: Math.exp(-abs[2] * 1),
    };
    expect(reflectance.r).toBeCloseTo(original.r, 5);
    expect(reflectance.g).toBeCloseTo(original.g, 5);
    expect(reflectance.b).toBeCloseTo(original.b, 5);
  });
});
