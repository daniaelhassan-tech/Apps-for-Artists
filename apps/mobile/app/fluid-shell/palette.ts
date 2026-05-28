/*
 * Palette source of truth for the fluid-shell game.
 *
 * The game pulls pigments from @afa/paint-data, converts their masstone hex
 * into linear-RGB for the fluid engine, and groups them into three rows
 * (cool / warm / neutral) for the dock.
 *
 * The active palette is one constant: ACTIVE_PALETTE_IDS. A future IAP layer
 * resolves entitlements and replaces that list; everything downstream (the
 * dock, the gesture handler, the recipe overlay) consumes the resolved
 * Swatch[] and PALETTE_ROWS without caring how the IDs were chosen.
 */

import { hexToRgb, srgbToLinear } from '@afa/color-engine';
import { PAINT_CONFIG } from '@afa/fluid-engine';
import {
  COOL_PIGMENT_IDS,
  NEUTRAL_PIGMENT_IDS,
  PIGMENTS,
  WARM_PIGMENT_IDS,
  type Pigment,
} from '@afa/paint-data';

export type Swatch = {
  id: string;
  name: string;
  hex: string;
  /**
   * Linear-light RGB of the pigment masstone, pre-scaled by
   * PAINT_CONFIG.SPLAT_INTENSITY so the splat color uniform can be used
   * verbatim. Dark pigments stay dark (no per-paint normalization).
   */
  color: { r: number; g: number; b: number };
};

export function pigmentToSwatch(p: Pigment): Swatch {
  const lin = srgbToLinear(hexToRgb(p.masstoneHex));
  const k = PAINT_CONFIG.SPLAT_INTENSITY;
  return {
    id: p.id,
    name: p.name,
    hex: p.masstoneHex,
    color: { r: lin.r * k, g: lin.g * k, b: lin.b * k },
  };
}

export function buildPalette(pigmentIds: readonly string[]): readonly Swatch[] {
  const result: Swatch[] = [];
  for (const id of pigmentIds) {
    const p = PIGMENTS.find((x) => x.id === id);
    if (p == null) {
      // eslint-disable-next-line no-console
      console.warn(`[palette] unknown pigment id "${id}" — skipping`);
      continue;
    }
    result.push(pigmentToSwatch(p));
  }
  return result;
}

/**
 * IAP swap point. Today: all 12 pigments. A future entitlements check
 * overrides this list to deliver per-user palette packs without touching
 * any consumer of ACTIVE_PALETTE / PALETTE_ROWS.
 */
export const ACTIVE_PALETTE_IDS: readonly string[] = [
  ...COOL_PIGMENT_IDS,
  ...WARM_PIGMENT_IDS,
  ...NEUTRAL_PIGMENT_IDS,
];

export const ACTIVE_PALETTE: readonly Swatch[] = buildPalette(ACTIVE_PALETTE_IDS);

/**
 * Active palette grouped into three bias rows for the dock layout.
 * Order is warm → cool → neutral so the dock reads top-to-bottom from
 * "leans yellow" to "leans blue" to "non-color." Rows that end up empty
 * (because the active list omits all of a bias) stay in the array as
 * empty arrays — the dock renders nothing for them.
 */
export const PALETTE_ROWS: readonly (readonly Swatch[])[] = [
  ACTIVE_PALETTE.filter((s) => WARM_PIGMENT_IDS.includes(s.id)),
  ACTIVE_PALETTE.filter((s) => COOL_PIGMENT_IDS.includes(s.id)),
  ACTIVE_PALETTE.filter((s) => NEUTRAL_PIGMENT_IDS.includes(s.id)),
];
