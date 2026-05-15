/*
 * 12-pigment palette laid out in cool/warm/neutral rows. Same selection
 * as apps/mobile/App.tsx@33d7ead and apps/playground/index.html — a
 * deliberate teaching structure (same hue family in two biases lets the
 * player feel the "same-bias mixes saturate, opposite-bias mixes mute"
 * rule). All pigment data is sourced from @afa/paint-data.
 *
 * Boundary file: this is the only place in the mode that touches
 * @afa/paint-data or @afa/color-engine conversion helpers.
 */

import { hexToRgb, srgbToLinear } from '@afa/color-engine';
import { PAINT_CONFIG } from '@afa/fluid-engine';
import { PIGMENTS, type Pigment } from '@afa/paint-data';

export interface Swatch {
  /** Pigment Color Index id (e.g. "PB15:0"). */
  readonly id: string;
  /** Display name from paint-data. */
  readonly name: string;
  /** Hex masstone for UI rendering of the swatch button. */
  readonly hex: string;
  /** Linear-RGB scaled by SPLAT_INTENSITY — feeds the engine splat. */
  readonly color: { readonly r: number; readonly g: number; readonly b: number };
}

function toSwatch(p: Pigment): Swatch {
  const lin = srgbToLinear(hexToRgb(p.masstoneHex));
  const k = PAINT_CONFIG.SPLAT_INTENSITY;
  return {
    id: p.id,
    name: p.name,
    hex: p.masstoneHex,
    color: { r: lin.r * k, g: lin.g * k, b: lin.b * k },
  };
}

// Three semantic rows: cool (toward blue), warm (toward yellow), neutral.
// Each row is yellow → green → blue → red. Cool row uses each color
// family's cooler pigment; warm row uses each family's warmer pigment.
export const COOL_IDS: ReadonlyArray<string> = ['PY175', 'PG7', 'PB15:3', 'PR122'];
export const WARM_IDS: ReadonlyArray<string> = ['PY154', 'PG36', 'PB15:0', 'PR112'];
export const NEUTRAL_IDS: ReadonlyArray<string> = ['PBr7', 'PW6:1', 'PBk7', 'PW6'];

function lookup(ids: ReadonlyArray<string>): Swatch[] {
  return ids.flatMap((id) => {
    const p = PIGMENTS.find((x) => x.id === id);
    return p ? [toSwatch(p)] : [];
  });
}

export const COOL_ROW = lookup(COOL_IDS);
export const WARM_ROW = lookup(WARM_IDS);
export const NEUTRAL_ROW = lookup(NEUTRAL_IDS);

/** All twelve pigments, flat. */
export const PALETTE: ReadonlyArray<Swatch> = [...COOL_ROW, ...WARM_ROW, ...NEUTRAL_ROW];

/** Lookup helper for converting a pigmentId → its display swatch. */
export function swatchFor(pigmentId: string): Swatch | undefined {
  return PALETTE.find((s) => s.id === pigmentId);
}
