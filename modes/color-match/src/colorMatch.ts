/*
 * The registered GameMode for color-match. The shell never imports this
 * directly — it imports the ALL_MODES array from modes/index.ts and
 * iterates. Adding a second mode means appending to that array, never
 * touching apps/mobile.
 *
 * The pure engine lives in ./engine. This module is thin wiring:
 * contract metadata + initial-state + score + Component.
 */

import type { GameMode } from '@afa/game-shell';

import { ColorMatchScreen } from './ColorMatchScreen';
import {
  initialColorMatchState,
  scoreColorMatchState,
  type ColorMatchScore,
  type ColorMatchState,
} from './engine';

export const colorMatch: GameMode<ColorMatchState, ColorMatchScore> = {
  id: 'color-match',
  manifest: {
    title: 'Color Match',
    shortDescription: 'Mix pigments to match a target color. Live ΔE2000 scoring.',
    iapSku: null,
  },
  initialState: initialColorMatchState,
  score: scoreColorMatchState,
  Component: ColorMatchScreen,
};
