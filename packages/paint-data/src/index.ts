export type { Bias, Opacity, Pigment } from './types';
export {
  COOL_PIGMENT_IDS,
  NEUTRAL_PIGMENT_IDS,
  PIGMENTS,
  STARTER_DOCK_IDS,
  WARM_PIGMENT_IDS,
  getPigment,
  requirePigment,
} from './pigments';
export type { NamedRecipe, RecipePart } from './namedRecipes';
export { NAMED_RECIPES, getRecipeByName } from './namedRecipes';
export { COLOR_TIPS } from './colorTips';
export type { PigmentSet } from './pigmentSets';
export { CARDER_SET_IDS, PIGMENT_SETS, getPigmentSet } from './pigmentSets';
// Curated tube-color catalog used by @afa/color-engine's `nameForHex` to
// label the displayed target swatch with its closest real-paint name. The
// names here describe what the color LOOKS like — not what is mixable
// from our 12 pigments. (Some entries name single-pigment tubes we don't
// carry; that's fine for naming the target, which is a precision lookup
// over hex distance, not a buy-list.)
export type { ArchivedReferenceColor } from './referenceColors.archive';
export { ARCHIVED_REFERENCE_COLORS } from './referenceColors.archive';
