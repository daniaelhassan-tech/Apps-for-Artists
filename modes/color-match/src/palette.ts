/*
 * Pigment palette for color-match — laid out in explicit cool / warm /
 * neutral rows.
 *
 *   Row 1 (cool):    Yellow Light  Quinacridone Magenta  Phthalo Green   Phthalo Blue
 *                    PY175         PR122                 (Blue Shade)    (Green Shade)
 *                                                        PG7             PB15:3   ← default
 *
 *   Row 2 (warm):    Yellow Medium Naphthol Red          Phthalo Green   Phthalo Blue
 *                    PY154         PR112                 (Yellow Shade)  (Red Shade)
 *                                                        PG36            PB15:0
 *
 *   Row 3 (neutral): Titan Buff    Titanium White        Raw Umber       Carbon Black
 *                    PW6:1         PW6                   PBr7            PBk7
 *
 * The cool/warm structure is the core teaching of the palette: cool
 * primaries (top row) mixed with their cool same-hue-family partner
 * (other top row pigments) produce saturated secondaries; mixing a cool
 * primary with the warm variant of its complement produces muted neutrals.
 * Columns align: every column is one hue family with its cool variant
 * above and its warm variant below.
 *
 * Column order: yellow → red → green → blue (per user direction).
 * Default starting pigment: PB15:3 (cool blue), index 3 in the flat list.
 *
 * Bias metadata comes from @afa/paint-data — each Pigment record has an
 * explicit `bias: 'warm' | 'cool' | 'neutral'` field. We trust those
 * labels rather than re-deriving from masstone hex math (the Lab
 * hue-angle approach is approximate; the bias field is authored).
 */

import { hexToRgb, srgbToLinear } from '@afa/color-engine';
import { PAINT_CONFIG } from '@afa/fluid-engine';
import { PIGMENTS, type Pigment } from '@afa/paint-data';

export interface Swatch {
  /** Pigment Color Index id (e.g. "PB15:0"). */
  readonly id: string;
  /** Display name from paint-data (e.g. "Phthalo Blue Red Shade"). */
  readonly name: string;
  /** Hex masstone for UI rendering of the swatch button. */
  readonly hex: string;
  /** Linear-RGB scaled by SPLAT_INTENSITY — feeds the engine splat. */
  readonly color: { readonly r: number; readonly g: number; readonly b: number };
  /** Warm / cool / neutral bias from the pigment record (authored, not derived). */
  readonly bias: 'warm' | 'cool' | 'neutral';
}

function toSwatch(p: Pigment): Swatch {
  const lin = srgbToLinear(hexToRgb(p.masstoneHex));
  const k = PAINT_CONFIG.SPLAT_INTENSITY;
  return {
    id: p.id,
    name: p.name,
    hex: p.masstoneHex,
    color: { r: lin.r * k, g: lin.g * k, b: lin.b * k },
    bias: p.bias,
  };
}

function findPigment(id: string): Pigment {
  const p = PIGMENTS.find((x) => x.id === id);
  if (p == null) throw new Error(`palette: missing pigment id "${id}"`);
  return p;
}

/**
 * Cool row — the cool variant of each primary, column-aligned with its
 * warm counterpart below. Column order: yellow → red → green → blue.
 */
const COOL_IDS = ['PY175', 'PR122', 'PG7', 'PB15:3'] as const;

/** Warm row — warm variants in the same column order. */
const WARM_IDS = ['PY154', 'PR112', 'PG36', 'PB15:0'] as const;

/** Neutrals — light to dark. */
const NEUTRAL_IDS = ['PW6:1', 'PW6', 'PBr7', 'PBk7'] as const;

export const COOL_ROW: ReadonlyArray<Swatch> = COOL_IDS.map((id) => toSwatch(findPigment(id)));
export const WARM_ROW: ReadonlyArray<Swatch> = WARM_IDS.map((id) => toSwatch(findPigment(id)));
export const NEUTRAL_ROW: ReadonlyArray<Swatch> = NEUTRAL_IDS.map((id) =>
  toSwatch(findPigment(id)),
);

/**
 * Flat palette in row-major order: row 1 (cool), row 2 (warm), row 3
 * (neutral). UI consumers iterate this for state purposes (selected
 * index, recipe lookups) and consume PALETTE_ROWS for layout.
 */
export const PALETTE: ReadonlyArray<Swatch> = [...COOL_ROW, ...WARM_ROW, ...NEUTRAL_ROW];

/** Pre-chunked rows for grid rendering. */
export const PALETTE_ROWS: ReadonlyArray<ReadonlyArray<Swatch>> = [COOL_ROW, WARM_ROW, NEUTRAL_ROW];

/** Swatches per row — the layout assumes a fixed-width grid. */
export const SWATCHES_PER_ROW = 4;

/** Default starting selection: Phthalo Blue (Green Shade) — cool blue. */
export const DEFAULT_PIGMENT_ID = 'PB15:3';
export const DEFAULT_PIGMENT_INDEX = PALETTE.findIndex((s) => s.id === DEFAULT_PIGMENT_ID);

/** Lookup helper for converting a pigmentId → its display swatch. */
export function swatchFor(pigmentId: string): Swatch | undefined {
  return PALETTE.find((s) => s.id === pigmentId);
}

/**
 * @deprecated Kept for any consumer still importing the chunked helper.
 * Use PALETTE_ROWS directly.
 */
export function chunkIntoRows(
  palette: ReadonlyArray<Swatch>,
  width: number = SWATCHES_PER_ROW,
): ReadonlyArray<ReadonlyArray<Swatch>> {
  if (width <= 0) return [palette];
  const out: Swatch[][] = [];
  for (let i = 0; i < palette.length; i += width) {
    out.push(palette.slice(i, i + width));
  }
  return out;
}
