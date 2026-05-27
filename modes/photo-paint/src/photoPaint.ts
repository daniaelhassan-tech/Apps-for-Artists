/*
 * The registered GameMode for photo-paint. Adding this to the ALL_MODES
 * registry (in modes/index.ts) makes the mode appear in the app shell
 * alongside color-match. The shell never imports this directly.
 *
 * Pure engine + UI live alongside in ./engine and ./PhotoPaintScreen.
 */

import type { GameMode } from '@afa/game-shell';

import { PhotoPaintScreen } from './PhotoPaintScreen';
import {
  initialPhotoPaintState,
  scorePhotoPaintState,
  type PhotoPaintScore,
  type PhotoPaintState,
} from './engine';

export const photoPaint: GameMode<PhotoPaintState, PhotoPaintScore> = {
  id: 'photo-paint',
  manifest: {
    title: 'Photo Paint',
    shortDescription:
      'Turn a photo into a painter’s palette. Mix every color, take it to the easel.',
    // Photo-paint is a Studio Pass tier feature. The shell uses this
    // SKU to render the Studio Pass badge and (in the real onboarding /
    // home flow) to gate entry behind the IAP. Stub matched to the
    // 'studio-pass' identifier; real IAP wiring lands with the broader
    // app UX rebuild.
    iapSku: 'studio-pass',
  },
  initialState: initialPhotoPaintState,
  score: scorePhotoPaintState,
  Component: PhotoPaintScreen,
};
