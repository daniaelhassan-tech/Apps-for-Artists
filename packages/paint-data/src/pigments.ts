import type { Pigment } from './types';

/**
 * Starter palette of 8 widely-used pigments. Names and Color Index codes are
 * generic industry-wide identifiers (public domain). Masstone hex values are
 * approximations adequate for the v0.1 NaiveRGBMixer. Reflectance curves are
 * deferred until the KubelkaMunkMixer ships.
 *
 * Sources for masstone approximations: handprint.com (Bruce MacEvoy), Color
 * Index database. All values are factual reference data, not brand-specific.
 */
export const PIGMENTS: readonly Pigment[] = [
  {
    id: 'PW6',
    name: 'Titanium White',
    ciCode: 'PW6',
    masstoneHex: '#F8F8F4',
    opacity: 'opaque',
    reflectance: null,
  },
  {
    id: 'PBk11',
    name: 'Mars Black',
    ciCode: 'PBk11',
    masstoneHex: '#1B1B1A',
    opacity: 'opaque',
    reflectance: null,
  },
  {
    id: 'PY35',
    name: 'Cadmium Yellow Medium',
    ciCode: 'PY35',
    masstoneHex: '#FFCB05',
    opacity: 'opaque',
    reflectance: null,
  },
  {
    id: 'PY3',
    name: 'Hansa Yellow Light',
    ciCode: 'PY3',
    masstoneHex: '#F9E11F',
    opacity: 'semiOpaque',
    reflectance: null,
  },
  {
    id: 'PR108',
    name: 'Cadmium Red Medium',
    ciCode: 'PR108',
    masstoneHex: '#D02830',
    opacity: 'opaque',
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
    id: 'PB15',
    name: 'Phthalo Blue',
    ciCode: 'PB15',
    masstoneHex: '#0E1B45',
    opacity: 'transparent',
    reflectance: null,
  },
  {
    id: 'PB29',
    name: 'Ultramarine Blue',
    ciCode: 'PB29',
    masstoneHex: '#1F2D77',
    opacity: 'semiOpaque',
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
