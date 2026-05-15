/*
 * Palette used by the color-match mode. Boundary file: this is the only
 * place in the mode that touches @afa/paint-data + @afa/color-engine
 * conversion helpers. The Component sees plain Swatch objects.
 */

import { hexToRgb, srgbToLinear } from '@afa/color-engine';
import { PAINT_CONFIG } from '@afa/fluid-engine';
import { PIGMENTS, type Pigment } from '@afa/paint-data';

export interface Swatch {
  /** Pigment Color Index id (e.g. "PB15"). */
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

// v0 palette — same six pigments the engine was tuned against. Future:
// surface as a per-pack import from @afa/paint-data once color packs ship.
const PIGMENT_IDS = ['PW6', 'PY175', 'PR112', 'PB15:0', 'PG7', 'PBr7'] as const;

export const PALETTE: readonly Swatch[] = PIGMENT_IDS.flatMap((id) => {
  const p = PIGMENTS.find((x) => x.id === id);
  return p ? [toSwatch(p)] : [];
});
