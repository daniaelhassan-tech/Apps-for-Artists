/**
 * Curated named target colors expressed as recipes against the 12 starter
 * pigments. The target hex shown to the player is computed by passing this
 * recipe through the active ColorMixer — so when we reveal the recipe to the
 * player, what they see really IS what makes that color.
 *
 * Catalog is grouped (informally — they all live in one array) into:
 *   - Art-historical / classical names (Payne's Grey, Viridian, Sap Green …)
 *   - Earth tones reachable from PBr7 + a hue (Burnt Sienna, Van Dyke …)
 *   - Pastel tints with PW6 (Sky Blue, Lavender, Peach …)
 *   - Modern/common tube colors (Mahogany, Hooker's Green, Navy …)
 *
 * Density matters: the chip's name lookup uses ΔE ≤ 2.5 (≈ score 90 on the
 * 100·exp(-ΔE/25) scale), so catalog entries need to cover the gamut
 * densely enough that most achievable targets land near one of them.
 * Falls back to describeHex() when no entry is within range.
 *
 * Source for names: Handprint.com (Bruce MacEvoy), Wikipedia pigment
 * articles, classical color-mixing references. Recipe weights are
 * hand-tuned against the SubtractiveMixer output — the mixed hex defines
 * what each name LOOKS like in our engine, regardless of what the same
 * name historically meant in a different binder or pigment set.
 */

export interface RecipePart {
  /** Pigment id matching `PIGMENTS[].id` (e.g. "PB15:3"). */
  readonly pigmentId: string;
  /** Relative weight; interpret as "parts" of this pigment in the recipe. */
  readonly parts: number;
}

export interface NamedRecipe {
  /** Display name shown to the player when the recipe is revealed. */
  readonly name: string;
  /** Ordered list of pigment parts. */
  readonly recipe: readonly RecipePart[];
}

export const NAMED_RECIPES: readonly NamedRecipe[] = [
  {
    name: 'Payne’s Grey',
    recipe: [
      { pigmentId: 'PB15:3', parts: 4 },
      { pigmentId: 'PBr7', parts: 1 },
      { pigmentId: 'PBk7', parts: 2 },
    ],
  },
  {
    name: 'Naples Yellow',
    recipe: [
      { pigmentId: 'PY154', parts: 2 },
      { pigmentId: 'PW6', parts: 4 },
      { pigmentId: 'PBr7', parts: 1 },
    ],
  },
  {
    name: 'Burnt Sienna',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PBr7', parts: 3 },
      { pigmentId: 'PY154', parts: 1 },
    ],
  },
  {
    name: 'Cerulean',
    recipe: [
      { pigmentId: 'PB15:3', parts: 2 },
      { pigmentId: 'PW6', parts: 3 },
      { pigmentId: 'PG7', parts: 1 },
    ],
  },
  {
    name: 'Viridian',
    recipe: [
      { pigmentId: 'PG7', parts: 3 },
      { pigmentId: 'PG36', parts: 1 },
      { pigmentId: 'PB15:3', parts: 1 },
    ],
  },
  {
    name: 'Yellow Ochre',
    recipe: [
      { pigmentId: 'PY154', parts: 3 },
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PW6', parts: 1 },
    ],
  },
  {
    name: 'Sap Green',
    recipe: [
      { pigmentId: 'PG36', parts: 2 },
      { pigmentId: 'PY175', parts: 2 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },
  {
    name: 'Indigo',
    recipe: [
      { pigmentId: 'PB15:0', parts: 3 },
      { pigmentId: 'PBk7', parts: 2 },
      { pigmentId: 'PR122', parts: 1 },
    ],
  },
  {
    name: 'Vermilion',
    recipe: [
      { pigmentId: 'PR112', parts: 3 },
      { pigmentId: 'PY175', parts: 1 },
    ],
  },
  {
    name: 'Terre Verte',
    recipe: [
      { pigmentId: 'PG36', parts: 2 },
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PW6', parts: 2 },
    ],
  },
  {
    name: 'Raw Sienna',
    recipe: [
      { pigmentId: 'PBr7', parts: 3 },
      { pigmentId: 'PY154', parts: 2 },
      { pigmentId: 'PW6', parts: 1 },
    ],
  },
  {
    name: 'Cobalt Violet',
    recipe: [
      { pigmentId: 'PR122', parts: 2 },
      { pigmentId: 'PB15:0', parts: 1 },
      { pigmentId: 'PW6', parts: 2 },
    ],
  },
  {
    name: 'Olive',
    recipe: [
      { pigmentId: 'PY154', parts: 3 },
      { pigmentId: 'PBk7', parts: 1 },
      { pigmentId: 'PBr7', parts: 1 },
    ],
  },
  {
    name: 'Alizarin Crimson',
    recipe: [
      { pigmentId: 'PR122', parts: 4 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },
  {
    name: 'Ultramarine',
    recipe: [
      { pigmentId: 'PB15:0', parts: 3 },
      { pigmentId: 'PR122', parts: 1 },
    ],
  },
  {
    name: 'Cadmium Orange',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PY154', parts: 3 },
    ],
  },
  {
    name: 'Davy’s Grey',
    recipe: [
      { pigmentId: 'PBk7', parts: 2 },
      { pigmentId: 'PW6', parts: 3 },
      { pigmentId: 'PBr7', parts: 1 },
    ],
  },
  {
    name: 'Sepia',
    recipe: [
      { pigmentId: 'PBr7', parts: 3 },
      { pigmentId: 'PBk7', parts: 2 },
    ],
  },
  {
    name: 'Terre Rosa',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PW6', parts: 2 },
    ],
  },
  {
    name: 'Mauve',
    recipe: [
      { pigmentId: 'PR122', parts: 2 },
      { pigmentId: 'PB15:3', parts: 1 },
      { pigmentId: 'PW6', parts: 2 },
    ],
  },

  // ─── Pastel tints (white-dominant) ────────────────────────────────────────
  {
    name: 'Bone White',
    recipe: [
      { pigmentId: 'PW6', parts: 6 },
      { pigmentId: 'PBr7', parts: 1 },
      { pigmentId: 'PY154', parts: 1 },
    ],
  },
  {
    name: 'Ivory',
    recipe: [
      { pigmentId: 'PW6', parts: 5 },
      { pigmentId: 'PY154', parts: 1 },
      { pigmentId: 'PBr7', parts: 1 },
    ],
  },
  {
    name: 'Cream',
    recipe: [
      { pigmentId: 'PW6', parts: 5 },
      { pigmentId: 'PY175', parts: 2 },
      { pigmentId: 'PBr7', parts: 1 },
    ],
  },
  {
    name: 'Pearl Grey',
    recipe: [
      { pigmentId: 'PW6', parts: 5 },
      { pigmentId: 'PBk7', parts: 1 },
      { pigmentId: 'PB15:3', parts: 1 },
    ],
  },
  {
    name: 'Sky Blue',
    recipe: [
      { pigmentId: 'PB15:3', parts: 1 },
      { pigmentId: 'PW6', parts: 4 },
      { pigmentId: 'PG7', parts: 1 },
    ],
  },
  {
    name: 'Powder Blue',
    recipe: [
      { pigmentId: 'PB15:3', parts: 1 },
      { pigmentId: 'PW6', parts: 6 },
    ],
  },
  {
    name: 'Periwinkle',
    recipe: [
      { pigmentId: 'PB15:0', parts: 2 },
      { pigmentId: 'PR122', parts: 1 },
      { pigmentId: 'PW6', parts: 4 },
    ],
  },
  {
    name: 'Lavender',
    recipe: [
      { pigmentId: 'PR122', parts: 1 },
      { pigmentId: 'PB15:0', parts: 1 },
      { pigmentId: 'PW6', parts: 4 },
    ],
  },
  {
    name: 'Lilac',
    recipe: [
      { pigmentId: 'PR122', parts: 1 },
      { pigmentId: 'PB15:0', parts: 1 },
      { pigmentId: 'PW6', parts: 6 },
    ],
  },
  {
    name: 'Rose Pink',
    recipe: [
      { pigmentId: 'PR122', parts: 2 },
      { pigmentId: 'PW6', parts: 5 },
    ],
  },
  {
    name: 'Peach',
    recipe: [
      { pigmentId: 'PR112', parts: 1 },
      { pigmentId: 'PY154', parts: 2 },
      { pigmentId: 'PW6', parts: 4 },
    ],
  },
  {
    name: 'Apricot',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PY154', parts: 3 },
      { pigmentId: 'PW6', parts: 3 },
    ],
  },
  {
    name: 'Mint',
    recipe: [
      { pigmentId: 'PG36', parts: 1 },
      { pigmentId: 'PW6', parts: 5 },
    ],
  },
  {
    name: 'Seafoam',
    recipe: [
      { pigmentId: 'PG7', parts: 1 },
      { pigmentId: 'PG36', parts: 1 },
      { pigmentId: 'PW6', parts: 5 },
    ],
  },

  // ─── Mid-tone saturated colors ────────────────────────────────────────────
  {
    name: 'Salmon',
    recipe: [
      { pigmentId: 'PR112', parts: 3 },
      { pigmentId: 'PY154', parts: 1 },
      { pigmentId: 'PW6', parts: 2 },
    ],
  },
  {
    name: 'Coral',
    recipe: [
      { pigmentId: 'PR112', parts: 3 },
      { pigmentId: 'PY154', parts: 2 },
      { pigmentId: 'PW6', parts: 1 },
    ],
  },
  {
    name: 'Tangerine',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PY154', parts: 4 },
    ],
  },
  {
    name: 'Marigold',
    recipe: [
      { pigmentId: 'PR112', parts: 1 },
      { pigmentId: 'PY154', parts: 4 },
    ],
  },
  {
    name: 'Mustard',
    recipe: [
      { pigmentId: 'PY154', parts: 4 },
      { pigmentId: 'PBr7', parts: 1 },
      { pigmentId: 'PG36', parts: 1 },
    ],
  },
  {
    name: 'Tan',
    recipe: [
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PY154', parts: 1 },
      { pigmentId: 'PW6', parts: 3 },
    ],
  },
  {
    name: 'Khaki',
    recipe: [
      { pigmentId: 'PG36', parts: 1 },
      { pigmentId: 'PY154', parts: 2 },
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PW6', parts: 1 },
    ],
  },
  {
    name: 'Terracotta',
    recipe: [
      { pigmentId: 'PR112', parts: 3 },
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PW6:1', parts: 2 },
    ],
  },
  {
    name: 'Lime',
    recipe: [
      { pigmentId: 'PY175', parts: 2 },
      { pigmentId: 'PG36', parts: 1 },
      { pigmentId: 'PW6', parts: 1 },
    ],
  },
  {
    name: 'Chartreuse',
    recipe: [
      { pigmentId: 'PY175', parts: 4 },
      { pigmentId: 'PG36', parts: 1 },
    ],
  },

  // ─── Deeper saturated reds & purples ──────────────────────────────────────
  {
    name: 'Carmine',
    recipe: [
      { pigmentId: 'PR122', parts: 3 },
      { pigmentId: 'PR112', parts: 1 },
    ],
  },
  {
    name: 'Magenta',
    recipe: [
      { pigmentId: 'PR122', parts: 4 },
      { pigmentId: 'PR112', parts: 1 },
    ],
  },
  {
    name: 'Maroon',
    recipe: [
      { pigmentId: 'PR122', parts: 2 },
      { pigmentId: 'PR112', parts: 1 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },
  {
    name: 'Burgundy',
    recipe: [
      { pigmentId: 'PR122', parts: 3 },
      { pigmentId: 'PR112', parts: 1 },
      { pigmentId: 'PBk7', parts: 2 },
    ],
  },
  {
    name: 'Plum',
    recipe: [
      { pigmentId: 'PR122', parts: 2 },
      { pigmentId: 'PB15:0', parts: 1 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },
  {
    name: 'Aubergine',
    recipe: [
      { pigmentId: 'PR122', parts: 2 },
      { pigmentId: 'PB15:0', parts: 2 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },

  // ─── Browns & earth deeps ─────────────────────────────────────────────────
  {
    name: 'Van Dyke Brown',
    recipe: [
      { pigmentId: 'PBr7', parts: 3 },
      { pigmentId: 'PBk7', parts: 2 },
      { pigmentId: 'PB15:0', parts: 1 },
    ],
  },
  {
    name: 'Mahogany',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PBr7', parts: 3 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },
  {
    name: 'Indian Red',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },
  {
    name: 'English Red',
    recipe: [
      { pigmentId: 'PR112', parts: 3 },
      { pigmentId: 'PBr7', parts: 1 },
    ],
  },
  {
    name: 'Russet',
    recipe: [
      { pigmentId: 'PR112', parts: 2 },
      { pigmentId: 'PBr7', parts: 3 },
      { pigmentId: 'PY154', parts: 1 },
    ],
  },

  // ─── Greens (deeper) ──────────────────────────────────────────────────────
  {
    name: 'Hooker’s Green',
    recipe: [
      { pigmentId: 'PG7', parts: 2 },
      { pigmentId: 'PBr7', parts: 1 },
      { pigmentId: 'PY154', parts: 1 },
    ],
  },
  {
    name: 'Forest Green',
    recipe: [
      { pigmentId: 'PG7', parts: 3 },
      { pigmentId: 'PBr7', parts: 1 },
      { pigmentId: 'PBk7', parts: 1 },
    ],
  },
  {
    name: 'Moss Green',
    recipe: [
      { pigmentId: 'PG36', parts: 2 },
      { pigmentId: 'PBr7', parts: 2 },
      { pigmentId: 'PY154', parts: 1 },
    ],
  },
  {
    name: 'Avocado',
    recipe: [
      { pigmentId: 'PG36', parts: 3 },
      { pigmentId: 'PBr7', parts: 1 },
      { pigmentId: 'PY154', parts: 1 },
    ],
  },
  {
    name: 'Phthalo Green',
    recipe: [
      { pigmentId: 'PG7', parts: 4 },
      { pigmentId: 'PG36', parts: 1 },
    ],
  },

  // ─── Blues (deeper) ───────────────────────────────────────────────────────
  {
    name: 'Prussian Blue',
    recipe: [
      { pigmentId: 'PB15:0', parts: 4 },
      { pigmentId: 'PBk7', parts: 1 },
      { pigmentId: 'PG7', parts: 1 },
    ],
  },
  {
    name: 'Navy',
    recipe: [
      { pigmentId: 'PB15:0', parts: 3 },
      { pigmentId: 'PBk7', parts: 2 },
    ],
  },
  {
    name: 'Slate Blue',
    recipe: [
      { pigmentId: 'PB15:0', parts: 2 },
      { pigmentId: 'PBk7', parts: 1 },
      { pigmentId: 'PW6', parts: 2 },
    ],
  },
  {
    name: 'Steel Blue',
    recipe: [
      { pigmentId: 'PB15:3', parts: 2 },
      { pigmentId: 'PBk7', parts: 1 },
      { pigmentId: 'PW6', parts: 2 },
    ],
  },

  // ─── Greys & darks ────────────────────────────────────────────────────────
  {
    name: 'Charcoal',
    recipe: [
      { pigmentId: 'PBk7', parts: 4 },
      { pigmentId: 'PBr7', parts: 1 },
      { pigmentId: 'PB15:3', parts: 1 },
    ],
  },
  {
    name: 'Smoke Grey',
    recipe: [
      { pigmentId: 'PW6', parts: 3 },
      { pigmentId: 'PBk7', parts: 1 },
      { pigmentId: 'PBr7', parts: 1 },
    ],
  },
];

export function getRecipeByName(name: string): NamedRecipe | undefined {
  return NAMED_RECIPES.find((r) => r.name === name);
}
