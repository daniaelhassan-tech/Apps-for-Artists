import { describe, expect, it } from 'vitest';
import { PIGMENTS, getPigment, requirePigment } from '../pigments';

describe('PIGMENTS palette', () => {
  it('contains exactly the 8 starter pigments', () => {
    expect(PIGMENTS).toHaveLength(8);
  });

  it('has unique ids', () => {
    const ids = PIGMENTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('id equals ciCode for every pigment', () => {
    for (const p of PIGMENTS) {
      expect(p.id).toBe(p.ciCode);
    }
  });

  it('every masstoneHex is a valid 7-char #RRGGBB string', () => {
    for (const p of PIGMENTS) {
      expect(p.masstoneHex).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it('every name follows a generic pigment naming convention (no brand prefixes)', () => {
    const FORBIDDEN_PREFIXES = ['Golden', 'Liquitex', 'Winsor', 'Sennelier', 'Holbein'];
    for (const p of PIGMENTS) {
      for (const prefix of FORBIDDEN_PREFIXES) {
        expect(p.name.toLowerCase()).not.toContain(prefix.toLowerCase());
      }
    }
  });

  it('ciCode matches the Color Index format (P + letter(s) + digits)', () => {
    for (const p of PIGMENTS) {
      expect(p.ciCode).toMatch(/^P[A-Za-z]+\d+$/);
    }
  });

  it('reflectance is null in v0.1 (KubelkaMunkMixer will populate later)', () => {
    for (const p of PIGMENTS) {
      expect(p.reflectance).toBeNull();
    }
  });
});

describe('pigment lookups', () => {
  it('getPigment returns the pigment for a known id', () => {
    expect(getPigment('PW6')?.name).toBe('Titanium White');
    expect(getPigment('PB15')?.name).toBe('Phthalo Blue');
  });

  it('getPigment returns undefined for an unknown id', () => {
    expect(getPigment('PX999')).toBeUndefined();
  });

  it('requirePigment throws for an unknown id', () => {
    expect(() => requirePigment('PX999')).toThrow(/Unknown pigment id/);
  });

  it('requirePigment returns the pigment for a known id', () => {
    expect(requirePigment('PY35').name).toBe('Cadmium Yellow Medium');
  });
});
