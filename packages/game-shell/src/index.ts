export type { GameMode, GameModeManifest, GameModeProps } from './GameMode';

// Color-match game engine — pure logic, renderer-agnostic. The mode
// package (modes/color-match) wires this to FluidCanvas + UI.
export type {
  ColorMatchDollop,
  ColorMatchPhase,
  ColorMatchScore,
  ColorMatchState,
  ColorMatchTool,
} from './color-match';
export {
  addDollopStamp,
  beginMix,
  clearDollops,
  currentMixLinearRgb,
  finalizeMix,
  initialColorMatchState,
  mixInputsFromDollops,
  newTarget,
  recipePartsString,
  scoreColorMatchState,
  toggleShowRecipe,
  tryAgain,
} from './color-match';
