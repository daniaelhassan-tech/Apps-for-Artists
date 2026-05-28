/*
 * Audio asset manifest. Filenames are generic ("paint-drag", not any
 * brand name) per the repo's trademark hygiene rule.
 *
 * Drop real .wav samples into `./assets/` before shipping. The placeholders
 * committed today are 50ms of silence so the build doesn't break.
 */

import type { FeedbackEvent } from './types';

// require() returns a metro asset module reference (number) at runtime.
// Type as `number` to keep this file portable; consumers pass the value
// straight to Audio.Sound.createAsync().
export const ASSETS: Partial<Record<FeedbackEvent, number>> = {
  paintTap: require('../assets/paint-tap.wav'),
  paintDragTick: require('../assets/paint-drag.wav'),
  paintLift: require('../assets/paint-lift.wav'),
  // stirStart / stirEnd reuse paintTap / paintLift for now; they get
  // their own samples once we have real audio.
};
