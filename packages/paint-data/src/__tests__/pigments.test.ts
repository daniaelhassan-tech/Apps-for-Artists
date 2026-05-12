import { describe, expect, it } from 'vitest';
import {
  COOL_PIGMENT_IDS,
  NEUTRAL_PIGMENT_IDS,
  PIGMENTS,
  WARM_PIGMENT_IDS,
  getPigment,
  requirePigment,
} from '../pigments';

describe('PIGMENTS palette', () => {
  it('contains exactly the 12 v0.1 pigments', () => {
    expect(PIGMENTS).toHaveLength(12);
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

  it('ciCode matches the Color Index format (P + letter(s) + digits, optional :variant)', () => {
    for (const p of PIGMENTS) {
      expect(p.ciCode).toMatch(/^P[A-Za-z]+\d+(:\d+)?$/);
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
    expect(getPigment('PB15:3')?.name).toBe('Phthalo Blue (Green Shade)');
  });

  it('getPigment handles colon-suffix Color Index variants', () => {
    expect(getPigment('PB15:0')?.name).toBe('Phthalo Blue (Red Shade)');
    expect(getPigment('PW6:1')?.name).toBe('Titan Buff');
  });

  it('getPigment returns undefined for an unknown id', () => {
    expect(getPigment('PX999')).toBeUndefined();
  });

  it('requirePigment throws for an unknown id', () => {
    expect(() => requirePigment('PX999')).toThrow(/Unknown pigment id/);
  });

  it('requirePigment returns the pigment for a known id', () => {
    expect(requirePigment('PY154').name).toBe('Benzimidazolone Yellow Medium');
  });
});

describe('color bias', () => {
  it('every pigment has a valid bias value', () => {
    const valid = new Set(['warm', 'cool', 'neutral']);
    for (const p of PIGMENTS) {
      expect(valid.has(p.bias)).toBe(true);
    }
  });

  it('bias-grouped id arrays partition all 12 pigments', () => {
    const all = [...COOL_PIGMENT_IDS, ...WARM_PIGMENT_IDS, ...NEUTRAL_PIGMENT_IDS];
    expect(all).toHaveLength(12);
    expect(new Set(all).size).toBe(12);
    const palette = new Set(PIGMENTS.map((p) => p.id));
    for (const id of all) expect(palette.has(id)).toBe(true);
  });

  it('every id in COOL_PIGMENT_IDS has bias=cool (and same for warm/neutral)', () => {
    for (const id of COOL_PIGMENT_IDS) expect(requirePigment(id).bias).toBe('cool');
    for (const id of WARM_PIGMENT_IDS) expect(requirePigment(id).bias).toBe('warm');
    for (const id of NEUTRAL_PIGMENT_IDS) expect(requirePigment(id).bias).toBe('neutral');
  });

  it('warm/cool yellow pair sanity: PY175 cool, PY154 warm', () => {
    expect(requirePigment('PY175').bias).toBe('cool');
    expect(requirePigment('PY154').bias).toBe('warm');
  });

  it('warm/cool blue pair sanity: PB15:3 cool, PB15:0 warm', () => {
    expect(requirePigment('PB15:3').bias).toBe('cool');
    expect(requirePigment('PB15:0').bias).toBe('warm');
  });
});
