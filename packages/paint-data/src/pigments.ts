import type { Pigment } from './types';

/**
 * v0.1 palette of 12 pigments, modeled on a common 12-tube professional acrylic
 * starter set. All names and Color Index codes are generic industry-wide
 * identifiers (public domain) — no brand names appear anywhere.
 *
 * Masstone hex values are approximations adequate for the NaiveRGBMixer.
 * They'll be replaced by spectral reflectance curves when KubelkaMunkMixer
 * lands. Sources for approximations: handprint.com (Bruce MacEvoy), Color
 * Index database, published pigment swatches.
 *
 * Color Index notation: PB15:3, PW6:1, etc. — the colon-suffix denotes a
 * specific crystalline form or variant of the base pigment. Standard
 * nomenclature; not brand-specific.
 */
export const PIGMENTS: readonly Pigment[] = [
  {
    id: 'PY175',
    name: 'Benzimidazolone Yellow Light',
    ciCode: 'PY175',
    masstoneHex: '#FAEC1F',
    opacity: 'semiOpaque',
    reflectance: null,
  },
  {
    id: 'PY154',
    name: 'Benzimidazolone Yellow Medium',
    ciCode: 'PY154',
    masstoneHex: '#FBC916',
    opacity: 'semiOpaque',
    reflectance: null,
  },
  {
    id: 'PR112',
    name: 'Naphthol Red Light',
    ciCode: 'PR112',
    masstoneHex: '#D63B2C',
    opacity: 'semiOpaque',
    reflectance: null,
  },
  {
    id: 'PR122',
    name: 'Quinacridone Magenta',
    ciCode: 'PR122',
    masstoneHex: '#A0234A',
    opacity: 'transparent',
    reflectance: null,
  },
  {
    id: 'PB15:0',
    name: 'Phthalo Blue (Red Shade)',
    ciCode: 'PB15:0',
    masstoneHex: '#0F1B45',
    opacity: 'transparent',
    reflectance: null,
  },
  {
    id: 'PB15:3',
    name: 'Phthalo Blue (Green Shade)',
    ciCode: 'PB15:3',
    masstoneHex: '#0E2B60',
    opacity: 'transparent',
    reflectance: null,
  },
  {
    id: 'PG7',
    name: 'Phthalo Green (Blue Shade)',
    ciCode: 'PG7',
    masstoneHex: '#004C3B',
    opacity: 'transparent',
    reflectance: null,
  },
  {
    id: 'PG36',
    name: 'Phthalo Green (Yellow Shade)',
    ciCode: 'PG36',
    masstoneHex: '#2B6E37',
    opacity: 'transparent',
    reflectance: null,
  },
  {
    id: 'PBr7',
    name: 'Raw Umber',
    ciCode: 'PBr7',
    masstoneHex: '#6B4423',
    opacity: 'semiOpaque',
    reflectance: null,
  },
  {
    id: 'PW6:1',
    name: 'Titan Buff',
    ciCode: 'PW6:1',
    masstoneHex: '#E0D6BC',
    opacity: 'opaque',
    reflectance: null,
  },
  {
    id: 'PBk7',
    name: 'Carbon Black',
    ciCode: 'PBk7',
    masstoneHex: '#0D0D0D',
    opacity: 'opaque',
    reflectance: null,
  },
  {
    id: 'PW6',
    name: 'Titanium White',
    ciCode: 'PW6',
    masstoneHex: '#F8F8F4',
    opacity: 'opaque',
    reflectance: null,
  },
];

const BY_ID = new Map<string, Pigment>(PIGMENTS.map((p) => [p.id, p]));

export function getPigment(id: string): Pigment | undefined {
  return BY_ID.get(id);
}

export function requirePigment(id: string): Pigment {
  const p = BY_ID.get(id);
  if (!p) throw new Error(`Unknown pigment id: ${id}`);
  return p;
}
