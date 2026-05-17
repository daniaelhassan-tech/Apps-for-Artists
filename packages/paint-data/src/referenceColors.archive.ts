/**
 * Curated tube-color reference catalog (109 entries covering the full hue
 * circle plus neutrals, drawn from a professional heavy-body acrylics
 * product line).
 *
 * Used by `nameForHex` to label the on-screen target swatch with its
 * closest real-paint name. Naming is a hex-distance lookup — it describes
 * what the color LOOKS LIKE, not what the player can mix. Many of these
 * are single-pigment tubes we don't carry in the 12-pigment Mixing Set
 * (Cadmium Red, Cobalt Blue, Cerulean, etc.); those names are still
 * meaningful as descriptive labels for nearby targets.
 *
 * A future paid-pack feature can reuse this catalog as a buy-list — each
 * entry becomes a purchasable pigment that unlocks new mixing recipes —
 * but the catalog's PRIMARY job is naming precision today.
 */

export interface ArchivedReferenceColor {
  /** Generic marketing name as the source catalog lists it (no brand prefix). */
  readonly name: string;
  /** Approximate masstone/applied-appearance hex (#RRGGBB). */
  readonly hex: string;
  /** Color Index code, when the paint is a single-pigment formulation. */
  readonly ciCode?: string;
}

export const ARCHIVED_REFERENCE_COLORS: readonly ArchivedReferenceColor[] = [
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

  // ─── Extended catalog (Wikipedia / W3C / common paint names) ──────────────
  // Generic public-domain color names with their canonical hex values,
  // added to fill density gaps. No brand prefixes. Hex values sourced
  // from Wikipedia's "List of Colors", W3C named colors, and common paint
  // references — all factual public-domain data. Goal: any reasonable
  // target landing on the chip should find SOMETHING in the catalog
  // within ΔE 2.5, instead of falling through to the procedural
  // describeHex labels.

  // Olives, khakis, sages (the dark-yellow / yellow-green gap)
  { name: 'Olive', hex: '#808000' },
  { name: 'Olive Drab', hex: '#6B7037' },
  { name: 'Dark Olive Green', hex: '#556B2F' },
  { name: 'Olive Brown', hex: '#5A5435' },
  { name: 'Drab', hex: '#967117' },
  { name: 'Citron', hex: '#9FA91F' },
  { name: 'Citrine', hex: '#E4D00A' },
  { name: 'Khaki', hex: '#C3B091' },
  { name: 'Dark Khaki', hex: '#BDB76B' },
  { name: 'Light Khaki', hex: '#F0E68C' },
  { name: 'Sage', hex: '#9CAF88' },
  { name: 'Sage Green', hex: '#B2AC88' },
  { name: 'Dark Sage', hex: '#598556' },
  { name: 'Camo Green', hex: '#78866B' },
  { name: 'Moss', hex: '#8A9A5B' },

  // Earth yellows, golds, mustards (warm-yellow gap)
  { name: 'Mustard', hex: '#D2A24C' },
  { name: 'Mustard Olive', hex: '#7A6C24' },
  { name: 'Goldenrod', hex: '#DAA520' },
  { name: 'Dark Goldenrod', hex: '#B8860B' },
  { name: 'Light Goldenrod', hex: '#FAFAD2' },
  { name: 'Pale Goldenrod', hex: '#EEE8AA' },
  { name: 'Old Gold', hex: '#CFB53B' },
  { name: 'Antique Gold', hex: '#C4A02C' },
  { name: 'Honey', hex: '#C18748' },
  { name: 'Honey Gold', hex: '#D2A557' },
  { name: 'Amber', hex: '#FFBF00' },
  { name: 'Dark Amber', hex: '#A07014' },
  { name: 'Wheat', hex: '#F5DEB3' },
  { name: 'Sand', hex: '#C2B280' },
  { name: 'Sandstone', hex: '#C9AB7F' },
  { name: 'Buff', hex: '#DAA06D' },
  { name: 'Tawny', hex: '#CD5700' },
  { name: 'Camel', hex: '#C19A6B' },

  // Browns (warm-dark gap — Raw Umber variants, mahoganies, chocolates)
  { name: 'Coffee', hex: '#6F4E37' },
  { name: 'Espresso', hex: '#4B2F1B' },
  { name: 'Cocoa Brown', hex: '#875F42' },
  { name: 'Mocha', hex: '#967259' },
  { name: 'Caramel', hex: '#AF6E4D' },
  { name: 'Walnut', hex: '#5C4033' },
  { name: 'Chestnut', hex: '#954535' },
  { name: 'Saddle Brown', hex: '#8B4513' },
  { name: 'Sienna Brown', hex: '#882D17' },
  { name: 'Bistre', hex: '#3D2B1F' },
  { name: 'Caput Mortuum', hex: '#592720' },
  { name: 'Liver Brown', hex: '#674C47' },
  { name: 'Wood Brown', hex: '#966F33' },
  { name: 'Bronze', hex: '#CD7F32' },
  { name: 'Russet Brown', hex: '#80461B' },
  { name: 'Dark Brown', hex: '#3D2B1F' },
  { name: 'Light Brown', hex: '#A0522D' },

  // Greys (cool / warm / slate / pewter — the desaturated-mid-tone gap)
  { name: 'Taupe', hex: '#483C32' },
  { name: 'Warm Taupe', hex: '#A89F91' },
  { name: 'Battleship Grey', hex: '#848482' },
  { name: 'Slate Grey', hex: '#708090' },
  { name: 'Light Slate Grey', hex: '#778899' },
  { name: 'Dark Slate Grey', hex: '#2F4F4F' },
  { name: 'Pewter', hex: '#A5A9A9' },
  { name: 'Stone Grey', hex: '#908070' },
  { name: 'Dove Grey', hex: '#6D6C6E' },
  { name: 'Gunmetal', hex: '#2C3539' },
  { name: 'Iron Grey', hex: '#5A5F66' },
  { name: 'Smoke Grey', hex: '#738276' },
  { name: 'Ash Grey', hex: '#B2BEB5' },
  { name: 'Charcoal Grey', hex: '#36454F' },

  // Greens (deeper / forest / pine / botanical)
  { name: 'Hunter Green', hex: '#355E3B' },
  { name: 'British Racing Green', hex: '#004225' },
  { name: 'Bottle Green', hex: '#006A4E' },
  { name: 'Pine Green', hex: '#01796F' },
  { name: 'Fern Green', hex: '#4F7942' },
  { name: 'Jade Green', hex: '#00A86B' },
  { name: 'Tea Green', hex: '#D0F0C0' },
  { name: 'Mint Green', hex: '#98FF98' },
  { name: 'Pistachio', hex: '#93C572' },
  { name: 'Asparagus', hex: '#7BA05B' },
  { name: 'Avocado Green', hex: '#568203' },
  { name: 'Lime Green', hex: '#32CD32' },
  { name: 'Spring Green', hex: '#00FF7F' },

  // Blues (cyan / cornflower / royal / midnight)
  { name: 'Cornflower Blue', hex: '#6495ED' },
  { name: 'Royal Blue', hex: '#4169E1' },
  { name: 'Dark Teal', hex: '#003F40' },
  { name: 'Cadet Blue', hex: '#5F9EA0' },
  { name: 'Air Force Blue', hex: '#5D8AA8' },
  { name: 'Maya Blue', hex: '#73C2FB' },
  { name: 'Powder Blue', hex: '#B0E0E6' },
  { name: 'Sky Blue Light', hex: '#87CEEB' },
  { name: 'Robin’s Egg Blue', hex: '#00CCCC' },
  { name: 'Midnight Blue', hex: '#191970' },
  { name: 'Indigo Blue', hex: '#3F00FF' },
  { name: 'Steel Blue', hex: '#4682B4' },
  { name: 'Slate Blue', hex: '#6A5ACD' },

  // Purples / violets
  { name: 'Royal Purple', hex: '#7851A9' },
  { name: 'Imperial Purple', hex: '#4F1369' },
  { name: 'Wisteria', hex: '#C9A0DC' },
  { name: 'Heather', hex: '#B7BEE0' },
  { name: 'Mulberry', hex: '#C54B8C' },
  { name: 'Eggplant Purple', hex: '#614051' },
  { name: 'Plum Purple', hex: '#8E4585' },
  { name: 'Orchid', hex: '#DA70D6' },
  { name: 'Lilac Purple', hex: '#C8A2C8' },

  // Reds / pinks (deep)
  { name: 'Brick Red', hex: '#CB4154' },
  { name: 'Bordeaux', hex: '#762335' },
  { name: 'Cardinal', hex: '#C41E3A' },
  { name: 'Wine Red', hex: '#722F37' },
  { name: 'Garnet', hex: '#733635' },
  { name: 'Rust', hex: '#B7410E' },
  { name: 'Tomato', hex: '#FF6347' },
  { name: 'Persimmon', hex: '#EC5800' },

  // Pinks (light)
  { name: 'Salmon Pink', hex: '#FF91A4' },
  { name: 'Old Rose', hex: '#C08081' },
  { name: 'Dusty Rose', hex: '#DCAE96' },
  { name: 'Blush', hex: '#DE5D83' },
  { name: 'Coral Pink', hex: '#F88379' },

  // ─── Utrecht-Studio-Series-style standard oil-paint tubes ────────────────
  // Generic-named tubes from a typical entry-level oil/acrylic product line.
  // "Hue" suffix marks substitute formulations (no genuine cadmium / cobalt /
  // alizarin in the tube; mixed pigments approximate the legacy name). These
  // were explicitly missing per user feedback.
  { name: 'Ivory Black', hex: '#1C1A18', ciCode: 'PBk9' },
  { name: 'Lamp Black', hex: '#0A0A0A', ciCode: 'PBk6' },
  { name: 'Mixing White', hex: '#F7F4ED', ciCode: 'PW6' },
  { name: 'Permanent Alizarin Crimson', hex: '#6B1828', ciCode: 'PR177' },
  { name: 'Permanent Rose', hex: '#C73671', ciCode: 'PV19' },
  { name: 'Cadmium Red Hue', hex: '#D6332B' },
  { name: 'Cadmium Red Light Hue', hex: '#E0411F' },
  { name: 'Cadmium Red Deep Hue', hex: '#A52A2A' },
  { name: 'Cadmium Yellow Hue', hex: '#FFB91D' },
  { name: 'Cadmium Yellow Light Hue', hex: '#FFEB3D' },
  { name: 'Cadmium Yellow Deep Hue', hex: '#FFA600' },
  { name: 'Cadmium Orange Hue', hex: '#F36F1F' },
  { name: 'Cerulean Blue Hue', hex: '#2A6F97' },
  { name: 'Viridian Hue', hex: '#40826D' },
  { name: 'Permanent Green Deep', hex: '#0F632E' },
  { name: 'Brown Madder', hex: '#6B2D1F' },
  { name: 'Burnt Sienna Light', hex: '#A66A4B' },
];

/**
 * Find the closest archived-color name to `hex`, returning null if nothing
 * is within `maxDeltaE`. Kept here so a future paid-pack feature can pull
 * names from this archive without re-deriving the lookup. Not exported
 * from the package index.
 */
export function findClosestArchivedName(
  hex: string,
  distance: (a: string, b: string) => number,
  maxDeltaE: number,
): string | null {
  let best: { name: string; d: number } | null = null;
  for (const ref of ARCHIVED_REFERENCE_COLORS) {
    const d = distance(ref.hex, hex);
    if (d < maxDeltaE && (best == null || d < best.d)) {
      best = { name: ref.name, d };
    }
  }
  return best?.name ?? null;
}
