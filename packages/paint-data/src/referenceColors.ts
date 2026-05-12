/**
 * Reference catalog of named oil/acrylic painting colors, used ONLY for fuzzy
 * name-matching of arbitrary target hexes. NOT a target source — targets are
 * generated from real-world color space (see slice 1.6) and named only when
 * they happen to land within ΔE of an entry here.
 *
 * Names sourced from the Golden Heavy Body Acrylics product line as listed on
 * dickblick.com — ~100 entries covering the full hue circle plus neutrals.
 *
 * Hex values authored from common art-pigment knowledge (handprint.com /
 * MacEvoy, Color Index references, published pigment swatches). These are
 * approximations adequate for ΔE-6 fuzzy matching. They should be validated
 * against authoritative Golden product photos before production ship.
 *
 * Why this is name-only (no recipes): most entries can't be reached from our
 * 12-pigment Golden Mixing Set. Cadmium Red Medium, for example, is a single
 * pigment (PR108) we don't carry. The catalog gives the player a name when
 * their target hex happens to be close to a recognizable color — it doesn't
 * promise that color is mixable from our palette.
 */

export interface ReferenceColor {
  /** Marketing name as Golden lists it (no brand prefix). */
  readonly name: string;
  /** Approximate masstone/applied-appearance hex (#RRGGBB). */
  readonly hex: string;
  /** Color Index code, when the paint is a single-pigment formulation. */
  readonly ciCode?: string;
}

export const REFERENCE_COLORS: readonly ReferenceColor[] = [
  // ─── Yellows ─────────────────────────────────────────────────
  { name: 'Cadmium Yellow Light', hex: '#FCEC36', ciCode: 'PY35' },
  { name: 'Cadmium Yellow Medium', hex: '#FBC916', ciCode: 'PY35' },
  { name: 'Cadmium Yellow Dark', hex: '#F2A900', ciCode: 'PY35' },
  { name: 'Cadmium Yellow Primrose', hex: '#FAFA50', ciCode: 'PY35' },
  { name: 'Cadmium Yellow Medium Hue', hex: '#FBC916' },
  { name: 'Hansa Yellow Opaque', hex: '#F8C42E', ciCode: 'PY74' },
  { name: 'Benzimidazolone Yellow Light', hex: '#FAEC1F', ciCode: 'PY175' },
  { name: 'Benzimidazolone Yellow Medium', hex: '#FBC916', ciCode: 'PY154' },
  { name: 'Bismuth Vanadate Yellow', hex: '#FAE61C', ciCode: 'PY184' },
  { name: 'Light Bismuth Yellow', hex: '#FCEC8C' },
  { name: 'Nickel Azo Yellow', hex: '#C58F1A', ciCode: 'PY150' },
  { name: 'Naples Yellow Hue', hex: '#F2DAA0' },
  { name: 'Naples Yellow Deep', hex: '#E2A22E' },
  { name: 'Indian Yellow Hue', hex: '#E08C1F' },
  { name: 'Yellow Ochre', hex: '#C18C2E', ciCode: 'PY43' },
  { name: 'Yellow Oxide', hex: '#C28A2E', ciCode: 'PY42' },
  { name: 'Raw Sienna', hex: '#B17744', ciCode: 'PBr7' },
  { name: 'Mars Yellow', hex: '#CB8930', ciCode: 'PY42' },
  { name: 'Isoindolinone Yellow', hex: '#E69B14', ciCode: 'PY110' },
  { name: 'Azo Gold', hex: '#C68F2B', ciCode: 'PY150' },
  { name: 'Diarylide Yellow', hex: '#FFC830', ciCode: 'PY83' },
  { name: 'Titanate Yellow', hex: '#FFEC54', ciCode: 'PBr24' },
  { name: 'Primary Yellow', hex: '#FFD100' },
  { name: 'Transparent Yellow Iron Oxide', hex: '#B6731C', ciCode: 'PY42' },
  { name: 'Titan Buff', hex: '#E0D6BC', ciCode: 'PW6:1' },
  { name: 'Green Gold', hex: '#7E812B', ciCode: 'PY129' },

  // ─── Oranges ─────────────────────────────────────────────────
  { name: 'Cadmium Orange', hex: '#F36F1F', ciCode: 'PO20' },
  { name: 'Pyrrole Orange', hex: '#EE5421', ciCode: 'PO73' },
  { name: 'Light Orange', hex: '#FFA251' },
  { name: 'Vat Orange', hex: '#F36421', ciCode: 'PO73' },
  { name: 'Fluorescent Orange', hex: '#FF6F00' },
  { name: 'Fluorescent Orange-Yellow', hex: '#FF9F1A' },
  { name: 'Benzimidazolone Burnt Orange', hex: '#A23B12', ciCode: 'PO62' },

  // ─── Reds ────────────────────────────────────────────────────
  { name: 'Cadmium Red Light', hex: '#E62E2D', ciCode: 'PR108' },
  { name: 'Cadmium Red Medium', hex: '#D62B1F', ciCode: 'PR108' },
  { name: 'Cadmium Red Medium Hue', hex: '#D62B1F' },
  { name: 'Cadmium Red Dark', hex: '#A41F1C', ciCode: 'PR108' },
  { name: 'Naphthol Red Light', hex: '#D63B2C', ciCode: 'PR112' },
  { name: 'Naphthol Red Medium', hex: '#C22323', ciCode: 'PR170' },
  { name: 'Pyrrole Red', hex: '#CC2017', ciCode: 'PR254' },
  { name: 'Pyrrole Red Light', hex: '#E03A22', ciCode: 'PR255' },
  { name: 'Pyrrole Red Dark', hex: '#A11A11', ciCode: 'PR264' },
  { name: 'Quinacridone Red', hex: '#B41F2D', ciCode: 'PR209' },
  { name: 'Permanent Maroon', hex: '#73151F', ciCode: 'PR179' },
  { name: 'Alizarin Crimson Hue', hex: '#7F1538' },
  { name: 'Fluorescent Red', hex: '#FE2018' },

  // ─── Pinks / Magentas ────────────────────────────────────────
  { name: 'Quinacridone Magenta', hex: '#A0234A', ciCode: 'PR122' },
  { name: 'Primary Magenta', hex: '#D11D5C' },
  { name: 'Medium Magenta', hex: '#C8326B' },
  { name: 'Light Magenta', hex: '#E2588F' },
  { name: 'Naphthol Pink', hex: '#E54A6A', ciCode: 'PR170' },
  { name: 'Fluorescent Pink', hex: '#FF45A0' },
  { name: 'Fluorescent Magenta', hex: '#E91C7A' },

  // ─── Violets / Purples ───────────────────────────────────────
  { name: 'Quinacridone Violet', hex: '#7B2452', ciCode: 'PV19' },
  { name: 'Dioxazine Purple', hex: '#3B1C4A', ciCode: 'PV23' },
  { name: 'Permanent Violet Dark', hex: '#4A1E3A' },
  { name: 'Ultramarine Violet', hex: '#534A8A', ciCode: 'PV15' },
  { name: 'Cobalt Violet Hue', hex: '#7B4E83' },
  { name: 'Medium Violet', hex: '#7B528A' },
  { name: 'Light Violet', hex: '#A492C2' },
  { name: 'Titan Violet Pale', hex: '#C5BACE' },
  { name: 'Violet Oxide', hex: '#5C3A4D' },

  // ─── Blues ───────────────────────────────────────────────────
  { name: 'Ultramarine Blue', hex: '#2C3A86', ciCode: 'PB29' },
  { name: 'Light Ultramarine Blue', hex: '#5A6BAB', ciCode: 'PB29' },
  { name: 'Cobalt Blue', hex: '#1857A4', ciCode: 'PB28' },
  { name: 'Cobalt Blue Hue', hex: '#1A5BA3' },
  { name: 'Cerulean Blue Deep', hex: '#1F8AB4', ciCode: 'PB36' },
  { name: 'Cerulean Blue Chromium', hex: '#2A92BE', ciCode: 'PB36' },
  { name: 'Manganese Blue Hue', hex: '#2A89BD' },
  { name: 'Phthalo Blue (Green Shade)', hex: '#0E2B60', ciCode: 'PB15:3' },
  { name: 'Phthalo Blue (Red Shade)', hex: '#0F1B45', ciCode: 'PB15:0' },
  { name: 'Light Phthalo Blue', hex: '#4D85C0' },
  { name: 'Anthraquinone Blue', hex: '#1D2A52', ciCode: 'PB60' },
  { name: 'Prussian Blue Hue', hex: '#1B2E4A' },
  { name: 'Smalt Hue', hex: '#3A4C8A' },
  { name: 'Azurite Hue', hex: '#3D5C9C' },
  { name: 'Primary Cyan', hex: '#0089C5' },
  { name: 'Fluorescent Blue', hex: '#0080FF' },

  // ─── Greens & Teals ──────────────────────────────────────────
  { name: 'Phthalo Green (Blue Shade)', hex: '#004C3B', ciCode: 'PG7' },
  { name: 'Phthalo Green (Yellow Shade)', hex: '#2B6E37', ciCode: 'PG36' },
  { name: 'Light Phthalo Green', hex: '#3FA08C' },
  { name: 'Viridian Green Hue', hex: '#1F715C' },
  { name: 'Cobalt Green', hex: '#1A7949', ciCode: 'PG19' },
  { name: 'Cobalt Teal', hex: '#56B8B5', ciCode: 'PG50' },
  { name: 'Cobalt Turquoise', hex: '#0F7D8C', ciCode: 'PB36' },
  { name: 'Turquoise (Phthalo)', hex: '#0F8C8C', ciCode: 'PG7' },
  { name: 'Light Turquoise (Phthalo)', hex: '#3DB3B3' },
  { name: 'Teal', hex: '#0F6C7A' },
  { name: 'Permanent Green Light', hex: '#43A14B' },
  { name: 'Light Green (Yellow Shade)', hex: '#7BC264' },
  { name: 'Light Green (Blue Shade)', hex: '#4FAA76' },
  { name: 'Sap Green Hue', hex: '#506831' },
  { name: 'Chromium Oxide Green', hex: '#5C6E40', ciCode: 'PG17' },
  { name: 'Chromium Oxide Green Dark', hex: '#3F4C2A' },
  { name: 'Hooker’s Green Hue', hex: '#3A523D' },
  { name: 'Terre Verte Hue', hex: '#736E4A' },
  { name: 'Terre Verte Historical Hue', hex: '#7C7758' },
  { name: 'Jenkins Green', hex: '#2A332A' },
  { name: 'Titan Green Pale', hex: '#A5BFA2' },
  { name: 'Fluorescent Chartreuse', hex: '#D0E832' },
  { name: 'Fluorescent Green', hex: '#19B900' },
  { name: 'Phosphorescent Green', hex: '#DCE5C0' },

  // ─── Browns / Earths ─────────────────────────────────────────
  { name: 'Raw Umber', hex: '#6B4423', ciCode: 'PBr7' },
  { name: 'Burnt Umber', hex: '#5E3D1F', ciCode: 'PBr7' },
  { name: 'Burnt Umber Light', hex: '#7E5328', ciCode: 'PBr7' },
  { name: 'Burnt Sienna', hex: '#8C3D17', ciCode: 'PBr7' },
  { name: 'Van Dyke Brown Hue', hex: '#3D2718' },
  { name: 'Red Oxide', hex: '#7E2A1F', ciCode: 'PR101' },
  { name: 'Transparent Red Iron Oxide', hex: '#9E3217', ciCode: 'PR101' },
  { name: 'Transparent Brown Iron Oxide', hex: '#5C3318', ciCode: 'PBr7' },
  { name: 'Titan Mars Pale', hex: '#DCBFAE' },

  // ─── Whites ──────────────────────────────────────────────────
  { name: 'Titanium White', hex: '#F8F8F4', ciCode: 'PW6' },
  { name: 'Zinc White', hex: '#F5F1E8', ciCode: 'PW4' },

  // ─── Grays ───────────────────────────────────────────────────
  { name: 'Payne’s Gray', hex: '#26303D' },
  { name: 'Graphite Gray', hex: '#1F1F1F', ciCode: 'PBk10' },
  { name: 'Neutral Gray N2', hex: '#3B3B3B' },
  { name: 'Neutral Gray N3', hex: '#525252' },
  { name: 'Neutral Gray N4', hex: '#6C6C6C' },
  { name: 'Neutral Gray N5', hex: '#878787' },
  { name: 'Neutral Gray N6', hex: '#A4A4A4' },
  { name: 'Neutral Gray N7', hex: '#C0C0C0' },
  { name: 'Neutral Gray N8', hex: '#DDDDDD' },

  // ─── Blacks ──────────────────────────────────────────────────
  { name: 'Carbon Black', hex: '#0D0D0D', ciCode: 'PBk7' },
  { name: 'Bone Black', hex: '#1B1816', ciCode: 'PBk9' },
  { name: 'Mars Black', hex: '#1A1410', ciCode: 'PBk11' },
];

/**
 * Find the closest reference color name to `hex`, returning null if nothing
 * is within `maxDeltaE`. The caller supplies a distance function so this
 * file stays engine-agnostic (color-engine depends on this file, not the
 * other way around).
 */
export function findClosestReferenceName(
  hex: string,
  distance: (a: string, b: string) => number,
  maxDeltaE: number,
): string | null {
  let best: { name: string; d: number } | null = null;
  for (const ref of REFERENCE_COLORS) {
    const d = distance(ref.hex, hex);
    if (d < maxDeltaE && (best == null || d < best.d)) {
      best = { name: ref.name, d };
    }
  }
  return best?.name ?? null;
}
