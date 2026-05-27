import type { Pigment } from './types';

/**
 * v0.1 palette of 12 pigments, modeled on a standard heavy-body acrylic
 * mixing set — a deliberate warm/cool pairing across yellow, red, blue, and
 * green plus four neutrals. All names and Color Index codes are generic
 * industry-wide identifiers (public domain) — no brand names appear anywhere.
 *
 * The warm/cool split is core to the product: same-bias mixes produce vivid
 * secondaries (cool yellow + cool blue → bright green), opposite-bias mixes
 * mute toward neutral. See `Bias` in types.ts and the project memory at
 * `project_apps_for_artists_color_bias.md` for the principle.
 *
 * Masstone hex values are approximations adequate for the NaiveRGBMixer.
 * They'll be replaced by spectral reflectance curves when KubelkaMunkMixer
 * lands. Sources: handprint.com (Bruce MacEvoy), Color Index database,
 * published pigment swatches.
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
    bias: 'cool',
    reflectance: null,
  },
  {
    id: 'PY154',
    name: 'Benzimidazolone Yellow Medium',
    ciCode: 'PY154',
    masstoneHex: '#FBC916',
    opacity: 'semiOpaque',
    bias: 'warm',
    reflectance: null,
  },
  {
    id: 'PR112',
    name: 'Naphthol Red Light',
    ciCode: 'PR112',
    masstoneHex: '#D63B2C',
    opacity: 'semiOpaque',
    bias: 'warm',
    reflectance: null,
  },
  {
    id: 'PR122',
    name: 'Quinacridone Magenta',
    ciCode: 'PR122',
    masstoneHex: '#A0234A',
    opacity: 'transparent',
    bias: 'cool',
    reflectance: null,
  },
  {
    id: 'PB15:0',
    name: 'Phthalo Blue (Red Shade)',
    ciCode: 'PB15:0',
    masstoneHex: '#0F1B45',
    opacity: 'transparent',
    bias: 'warm',
    reflectance: null,
  },
  {
    id: 'PB15:3',
    name: 'Phthalo Blue (Green Shade)',
    ciCode: 'PB15:3',
    masstoneHex: '#0E2B60',
    opacity: 'transparent',
    bias: 'cool',
    reflectance: null,
  },
  {
    id: 'PG7',
    name: 'Phthalo Green (Blue Shade)',
    ciCode: 'PG7',
    masstoneHex: '#004C3B',
    opacity: 'transparent',
    bias: 'cool',
    reflectance: null,
  },
  {
    id: 'PG36',
    name: 'Phthalo Green (Yellow Shade)',
    ciCode: 'PG36',
    masstoneHex: '#2B6E37',
    opacity: 'transparent',
    bias: 'warm',
    reflectance: null,
  },
  {
    id: 'PBr7',
    name: 'Raw Umber',
    ciCode: 'PBr7',
    masstoneHex: '#6B4423',
    opacity: 'semiOpaque',
    bias: 'neutral',
    reflectance: null,
  },
  {
    id: 'PW6:1',
    name: 'Titan Buff',
    ciCode: 'PW6:1',
    masstoneHex: '#E0D6BC',
    opacity: 'opaque',
    bias: 'neutral',
    reflectance: null,
  },
  {
    id: 'PBk7',
    name: 'Carbon Black',
    ciCode: 'PBk7',
    masstoneHex: '#0D0D0D',
    opacity: 'opaque',
    bias: 'neutral',
    reflectance: null,
  },
  {
    id: 'PW6',
    name: 'Titanium White',
    ciCode: 'PW6',
    masstoneHex: '#F8F8F4',
    opacity: 'opaque',
    bias: 'neutral',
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

/**
 * Pigment IDs grouped by bias, in display order (yellow → green → blue → red).
 * Used by the palette UI to lay out cool / warm / neutral rows. Single source
 * of truth — both UI and engine should read these constants, never hardcode.
 */
export const COOL_PIGMENT_IDS: readonly string[] = ['PY175', 'PG7', 'PB15:3', 'PR122'];
export const WARM_PIGMENT_IDS: readonly string[] = ['PY154', 'PG36', 'PB15:0', 'PR112'];
export const NEUTRAL_PIGMENT_IDS: readonly string[] = ['PBr7', 'PW6:1', 'PBk7', 'PW6'];

/**
 * The 12 pigments a new player starts with in their **active palette**. This
 * is the canonical default — what every fresh install gets in the dock before
 * any progression / IAP / photo-paint sessions have added more pigments.
 *
 * Order is the canonical reading order (cool → warm → neutral). Individual
 * modes are free to re-sort for their own UI layouts (e.g. color-match-game
 * arranges them as three rows with column-aligned hue families).
 */
export const STARTER_DOCK_IDS: readonly string[] = [
  ...COOL_PIGMENT_IDS,
  ...WARM_PIGMENT_IDS,
  ...NEUTRAL_PIGMENT_IDS,
];
