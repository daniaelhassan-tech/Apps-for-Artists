/*
 * Paint palette for the fluid demo. Pulls a handful of pigments from
 * @afa/paint-data and converts their hex masstone to linear-RGB vec3 floats
 * suitable for use as the splat-color uniform.
 *
 * Boundary note: this module is the *only* place inside fluid-demo that
 * imports from @afa/color-engine or @afa/paint-data. The simulator stays
 * colorless — splat colors arrive as plain numeric triples.
 */

import { hexToRgb, srgbToLinear } from '@afa/color-engine';
import { PAINT_CONFIG } from '@afa/fluid-engine';
import { PIGMENTS, type Pigment } from '@afa/paint-data';

export type PaintSwatch = {
  id: string;
  name: string;
  hex: string;
  // True linear-light RGB of the masstone, scaled by PAINT_CONFIG.SPLAT_INTENSITY.
  // NOT normalized per-paint — dark pigments stay dark (their actual hue),
  // and the display shader's smoothstep alpha keeps them from looking
  // transparent. Earlier normalization was hue-shifting raw umber to orange
  // and phthalo green to neon green; that's been removed.
  color: { r: number; g: number; b: number };
};

function pigmentToSwatch(p: Pigment): PaintSwatch {
  const lin = srgbToLinear(hexToRgb(p.masstoneHex));
  const k = PAINT_CONFIG.SPLAT_INTENSITY;
  return {
    id: p.id,
    name: p.name,
    hex: p.masstoneHex,
    color: { r: lin.r * k, g: lin.g * k, b: lin.b * k },
  };
}

// Five paints chosen for visual range across the dye field: white, two
// yellows (warm + cool), a red, an ultramarine-shade blue, a green, an
// earth tone, and a dark for shading. The full pigment set lives in
// @afa/paint-data and can be swapped in.
const DEMO_PIGMENT_IDS = ['PW6', 'PY175', 'PR112', 'PB15:0', 'PG7', 'PBr7'] as const;

export const PAINT_PALETTE: readonly PaintSwatch[] = DEMO_PIGMENT_IDS.flatMap((id) => {
  const pigment = PIGMENTS.find((p) => p.id === id);
  if (pigment == null) return [];
  return [pigmentToSwatch(pigment)];
});
