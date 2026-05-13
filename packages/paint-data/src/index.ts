export type { Bias, Opacity, Pigment } from './types';
export {
  COOL_PIGMENT_IDS,
  NEUTRAL_PIGMENT_IDS,
  PIGMENTS,
  WARM_PIGMENT_IDS,
  getPigment,
  requirePigment,
} from './pigments';
export type { NamedRecipe, RecipePart } from './namedRecipes';
export { NAMED_RECIPES, getRecipeByName } from './namedRecipes';
export { COLOR_TIPS } from './colorTips';
// NOTE: referenceColors.archive.ts intentionally NOT exported.
// 109 reference-tube colors held there as dormant data for a future
// paid-pack feature. Active name catalog: NAMED_RECIPES (hand-authored,
// recipe-based) plus generatedColors in @afa/color-engine.
