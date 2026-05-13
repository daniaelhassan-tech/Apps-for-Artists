/**
 * Curated named target colors expressed as recipes against the 12 starter
 * pigments. The target hex shown to the player is computed by passing this
 * recipe through the active ColorMixer — so when we reveal the recipe to the
 * player, what they see really IS what makes that color.
 *
 * Ported from the design prototype (apps-for-artists/project/paint-data.js,
 * `NAMED_RECIPES_RAW`). 20 entries covering classic art-historical color
 * names that are reachable from the standard heavy-body mixing set.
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
];

export function getRecipeByName(name: string): NamedRecipe | undefined {
  return NAMED_RECIPES.find((r) => r.name === name);
}
