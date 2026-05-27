export { colorMatch } from './colorMatch';
// Types live in ./engine — re-exported here for consumer convenience.
export type { ColorMatchScore, ColorMatchState } from './engine';

// ─── Public surface for photo-paint-game (the sanctioned mode-to-mode
// import, per ADR-0005). Other modes do not import any of the following.
// ────────────────────────────────────────────────────────────────────────────

export { ColorMatchScreen, type ColorMatchScreenProps } from './ColorMatchScreen';
export {
  colorMatchStateForTarget,
  initialColorMatchState,
  mixInputsFromDollops,
  scoreColorMatchState,
} from './engine';
