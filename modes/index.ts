/*
 * The ALL_MODES registry — the one file that changes when a new game
 * mode ships. apps/mobile and game-shell/ModeHost both iterate this list;
 * neither imports a specific mode directly.
 *
 * Adding a mode means: scaffold under modes/<id>/, implement the
 * GameMode<TState, TScore> contract, append its export here.
 */

import type { GameMode } from '@afa/game-shell';
import { colorMatch } from '@afa/mode-color-match';
//import { photoPaint } from '@afa/mode-photo-paint';

export const ALL_MODES: ReadonlyArray<GameMode<unknown, unknown>> = [
  // Cast: each mode parameterizes <TState, TScore> with its own types.
  // Consumers iterating the registry treat them opaquely; the host
  // only ever invokes the contract methods, never inspects state shape.
  colorMatch as unknown as GameMode<unknown, unknown>,
  //photoPaint as unknown as GameMode<unknown, unknown>,
];
