/**
 * Mapping from our 12-pigment palette → mixbox's built-in pigment RGB triplets.
 *
 * Mixbox (Sochorová & Jamriška, SIGGRAPH Asia 2021, "Practical Pigment Mixing
 * for Digital Painting", scrtwpns.com/mixbox) does NOT take pigment indices.
 * Instead, every sRGB input is decoded into a 7-dimensional "latent" via a
 * polynomial trained on real Kubelka-Munk data, so the engine knows the
 * pigment behaviour for any RGB triplet that lies inside its trained palette.
 *
 * For each of our 12 pigment IDs we pick the mixbox-shipped pigment RGB that
 * best represents its mixing behaviour. Pure (255,255,255) for Titanium White
 * and (0,0,0) for Carbon Black are well-behaved inputs even though they are
 * not listed as named pigments — the latent decoder reproduces them as the
 * "tinter" and "shader" expected behaviour.
 *
 * Mixbox 2.0's named pigment swatches (sRGB 0-255), from the package README:
 *   Cadmium Yellow        [254, 236,   0]
 *   Hansa Yellow          [252, 211,   0]
 *   Cadmium Orange        [255, 105,   0]
 *   Cadmium Red           [255,  39,   2]
 *   Quinacridone Magenta  [128,   2,  46]
 *   Cobalt Violet         [ 78,   0,  66]
 *   Ultramarine Blue      [ 25,   0,  89]
 *   Cobalt Blue           [  0,  33, 133]
 *   Phthalo Blue          [ 13,  27,  68]
 *   Phthalo Green         [  0,  60,  50]
 *   Permanent Green       [  7, 109,  22]
 *   Sap Green             [107, 148,   4]
 *   Burnt Sienna          [123,  72,   0]
 */

export interface MixboxMapping {
  /** Our pigment id (Color Index). */
  readonly pigmentId: string;
  /** sRGB triplet (0..255) to feed mixbox.rgbToLatent. */
  readonly rgb: readonly [number, number, number];
  /** Name of the mixbox-shipped pigment we mapped to (for traceability). */
  readonly mixboxPigment: string;
  /** One-line rationale for the substitution. */
  readonly rationale: string;
}

export const MIXBOX_MAPPING: readonly MixboxMapping[] = [
  // PY175 Benzimidazolone Yellow Light — cool, green-leaning yellow. Mixbox's
  // Hansa Yellow is the closest cool yellow in the trained palette.
  {
    pigmentId: 'PY175',
    rgb: [252, 211, 0],
    mixboxPigment: 'Hansa Yellow',
    rationale: 'cool/green-leaning yellow — closest match in mixbox palette',
  },

  // PY154 Benzimidazolone Yellow Medium — warm, slightly red-leaning yellow.
  // Cadmium Yellow is mixbox's warm yellow.
  {
    pigmentId: 'PY154',
    rgb: [254, 236, 0],
    mixboxPigment: 'Cadmium Yellow',
    rationale: "warm medium yellow — Cadmium Yellow is mixbox's warm-yellow primary",
  },

  // PR112 Naphthol Red Light — warm red, yellow-leaning. Mixbox\'s Cadmium Red
  // is also a warm red. FLAG: Cadmium Red sits notably warmer/more orange than
  // Naphthol Red Light; consider Cadmium Orange blended if hue gap shows.
  {
    pigmentId: 'PR112',
    rgb: [255, 39, 2],
    mixboxPigment: 'Cadmium Red',
    rationale: 'warm red (yellow-leaning) — Cadmium Red is closest; modest hue gap, flagged',
  },

  // PR122 Quinacridone Magenta — cool, blue-leaning red. Direct match in mixbox.
  {
    pigmentId: 'PR122',
    rgb: [128, 2, 46],
    mixboxPigment: 'Quinacridone Magenta',
    rationale: 'direct match — same Color Index pigment in mixbox set',
  },

  // PB15:0 Phthalo Blue (Red Shade) — warmer phthalo. Mixbox only ships one
  // phthalo blue (closer to PB15:3); Ultramarine adds the red-shift we want.
  // Use Ultramarine Blue as the closest red-shaded blue in the mixbox set.
  {
    pigmentId: 'PB15:0',
    rgb: [25, 0, 89],
    mixboxPigment: 'Ultramarine Blue',
    rationale: 'red-shade phthalo — mixbox has only one phthalo; Ultramarine is the warmer blue',
  },

  // PB15:3 Phthalo Blue (Green Shade) — direct match in mixbox.
  {
    pigmentId: 'PB15:3',
    rgb: [13, 27, 68],
    mixboxPigment: 'Phthalo Blue',
    rationale: 'direct match — Phthalo Blue in mixbox is GS-equivalent',
  },

  // PG7 Phthalo Green (Blue Shade) — direct match in mixbox.
  {
    pigmentId: 'PG7',
    rgb: [0, 60, 50],
    mixboxPigment: 'Phthalo Green',
    rationale: 'direct match — Phthalo Green in mixbox is blue-shade',
  },

  // PG36 Phthalo Green (Yellow Shade) — yellower than PG7. Mixbox lacks
  // PG36 directly; Permanent Green is the next-yellower green in the set.
  {
    pigmentId: 'PG36',
    rgb: [7, 109, 22],
    mixboxPigment: 'Permanent Green',
    rationale: "yellow-shade phthalo — Permanent Green is mixbox's warmer/yellower green",
  },

  // PBr7 Raw Umber — Burnt Sienna is the only earth in mixbox\'s palette.
  // It is redder/warmer than raw umber; FLAG hue gap.
  {
    pigmentId: 'PBr7',
    rgb: [123, 72, 0],
    mixboxPigment: 'Burnt Sienna',
    rationale: 'only earth pigment in mixbox set — Burnt Sienna is warmer than Raw Umber, flagged',
  },

  // PW6:1 Titan Buff — tinted white. No direct match. Use a tinted off-white
  // RGB approximating Titan Buff\'s masstone (#E0D6BC). Mixbox will decode this
  // as a near-white with a warm bias, which is the desired behaviour.
  {
    pigmentId: 'PW6:1',
    rgb: [224, 214, 188],
    mixboxPigment: 'tinted white (off-palette)',
    rationale: 'no direct match — off-white RGB approximating Titan Buff masstone',
  },

  // PBk7 Carbon Black — pure black. Mixbox decodes (0,0,0) as a neutral
  // shader. No named black in the palette but the latent decoder is well
  // behaved at the corner.
  {
    pigmentId: 'PBk7',
    rgb: [0, 0, 0],
    mixboxPigment: 'pure black (off-palette)',
    rationale: 'no named black in mixbox; (0,0,0) decodes as a neutral shader',
  },

  // PW6 Titanium White — pure white. Mixbox decodes (255,255,255) as a clean
  // tinter, which is the desired behaviour for titanium white.
  {
    pigmentId: 'PW6',
    rgb: [255, 255, 255],
    mixboxPigment: 'pure white (off-palette)',
    rationale: 'no named white in mixbox; (255,255,255) decodes as a clean tinter',
  },
];

const BY_ID = new Map<string, MixboxMapping>(MIXBOX_MAPPING.map((m) => [m.pigmentId, m]));

export function getMixboxMapping(pigmentId: string): MixboxMapping | undefined {
  return BY_ID.get(pigmentId);
}

export function requireMixboxMapping(pigmentId: string): MixboxMapping {
  const m = BY_ID.get(pigmentId);
  if (!m) throw new Error(`No mixbox mapping for pigment id: ${pigmentId}`);
  return m;
}
