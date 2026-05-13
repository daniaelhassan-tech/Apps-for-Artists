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
import { PIGMENTS, type Pigment } from '@afa/paint-data';

export type PaintSwatch = {
  id: string;
  name: string;
  hex: string;
  // Linear-light RGB, scaled by splatIntensity. This is what the splat shader
  // adds to the dye field — values >1 are fine and produce HDR splats that
  // saturate the diffuse-shading in the display shader.
  color: { r: number; g: number; b: number };
};

// Splat intensity multiplier. Dobryakov uses ~0.15 for HSV→RGB→splat in his
// rainbow path; we lift it to give heavier-body opacity in the dye field.
// Tuned empirically — bump higher (1.0+) for more saturation, lower for
// more washed-out paint.
const SPLAT_INTENSITY = 0.6;

function pigmentToSwatch(p: Pigment): PaintSwatch {
  const lin = srgbToLinear(hexToRgb(p.masstoneHex));
  return {
    id: p.id,
    name: p.name,
    hex: p.masstoneHex,
    color: {
      r: lin.r * SPLAT_INTENSITY,
      g: lin.g * SPLAT_INTENSITY,
      b: lin.b * SPLAT_INTENSITY,
    },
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
