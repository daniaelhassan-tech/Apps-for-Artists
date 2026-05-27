// GameMode contract + mode-host runtime. Mode-agnostic; specific game
// engines (color-match, future modes) live inside their own modes/<id>/
// package and never re-export through here. Persistence and host wiring
// are the shared concerns this package owns.

export type { GameMode, GameModeManifest, GameModeProps } from './GameMode';
export { ModeHost } from './ModeHost';
export { loadState, saveState, clearState } from './persistence';
export type { PigmentId } from './activePalette';
export {
  addPigment,
  clearActivePalette,
  getActivePalette,
  setActivePalette,
} from './activePalette';
export type { FeatureFlags } from './featureFlags';
export { DEFAULT_FLAGS, getFlags, resetFlagOverrides, setFlagOverride } from './featureFlags';
