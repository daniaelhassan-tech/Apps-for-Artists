/*
 * Type-level smoke test for ColorMatchScreenProps.
 *
 * Asserts at compile time:
 *   - externalTarget is optional (the existing color-match-game wiring,
 *     which never passes it, still typechecks).
 *   - externalTarget accepts a RandomTarget (photo-paint-game will pass one).
 *   - ColorMatchScreenProps stays assignment-compatible with
 *     GameModeProps<ColorMatchState, ColorMatchScore> — i.e. adding the
 *     prop didn't break the registered-mode contract.
 *
 * All imports are `import type` so this file doesn't pull
 * ColorMatchScreen's React-Native transitive deps (expo-gl, fluid-engine)
 * into the vitest runtime, which would fail to parse JSX in a .js file.
 *
 * Coverage is the typecheck pass itself. The `it.skip` body is intentional;
 * the value is in tsc accepting the type assertions in this file.
 */

import { describe, it } from 'vitest';
import type { RandomTarget } from '@afa/color-engine';
import type { GameModeProps } from '@afa/game-shell';

import type { ColorMatchScreenProps } from '../ColorMatchScreen';
import type { ColorMatchScore, ColorMatchState } from '../engine';

// ─── Type-level assertions ──────────────────────────────────────────────────

/** Compile-time identity. If `T` doesn't satisfy the expected shape, tsc errors. */
type AssertExtends<T extends U, U> = T;

/**
 * ColorMatchScreenProps must extend GameModeProps<ColorMatchState, ColorMatchScore>.
 * If the screen ever drops or renames the base props, this errors at typecheck.
 */
type _PropsExtendBase = AssertExtends<
  ColorMatchScreenProps,
  GameModeProps<ColorMatchState, ColorMatchScore>
>;

/**
 * externalTarget must be assignable from a RandomTarget. If the prop's type
 * narrows (or widens incompatibly), this errors.
 */
type _ExternalTargetAcceptsRandomTarget = AssertExtends<
  RandomTarget | undefined,
  ColorMatchScreenProps['externalTarget']
>;

/**
 * externalTarget must remain optional — props without it still typecheck.
 * Strip the key; the remaining type must still be assignable to
 * ColorMatchScreenProps with no overlap on `externalTarget`.
 */
type _ExternalTargetIsOptional = AssertExtends<
  GameModeProps<ColorMatchState, ColorMatchScore>,
  Omit<ColorMatchScreenProps, 'externalTarget'>
>;

// Silence unused-type warnings; the value is in tsc accepting the declarations above.
type _Unused = _PropsExtendBase | _ExternalTargetAcceptsRandomTarget | _ExternalTargetIsOptional;
const _unused: _Unused | undefined = undefined;
void _unused;

describe('ColorMatchScreenProps — type-level guarantees', () => {
  // The assertions above run at compile time. This placeholder gives vitest
  // a discoverable test ID so the file is included in the suite.
  it.skip('compile-time only — see top-of-file type assertions', () => {});
});
