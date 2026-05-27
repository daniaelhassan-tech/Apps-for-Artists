/*
 * Color-match game engine — pure TypeScript, no React, no rendering.
 *
 * Owns: the state machine (phase, dollops, swatched, hint, showRecipe,
 * mixesCompleted, lastZenIndex), pure reducers, target generation,
 * analytical scoring (deltaE2000 + scoreFromDeltaE), painter's-vocab
 * feedback generation. This module is renderer-agnostic — the mode UI
 * (`../ColorMatchScreen.tsx`) wires it to a renderer and gestures.
 *
 * Phases:
 *   placing  — player adds dollops; no score visible.
 *   mixing   — knife committed; brief stir transition. The renderer
 *              chooses how long; the engine doesn't time-step itself.
 *   revealed — final mix laid down, score + hint shown. Player can keep
 *              painting (gestures call addDollopStamp again) and re-press
 *              fully-mix to update the score in place.
 *
 * Re-mix flow: after the first reveal, `addDollopStamp` continues to
 * accept new stamps. `beginMix` accepts `revealed` as a valid start phase
 * (in addition to `placing`), kicks off another stir, then `finalizeMix`
 * recomputes hex + score + hint and increments `mixesCompleted`.
 *
 * Pure module — no I/O. The mode package persists state via the
 * game-shell `ModeHost` wrapper.
 */

import {
  deltaE2000,
  hexToLab,
  hexToRgb,
  labToHex,
  pickRandomAchievableTarget,
  scoreFromDeltaE,
  srgbToLinear,
  SubtractiveMixer,
  type MixInput,
  type RandomTarget,
} from '@afa/color-engine';

import { feedbackFor } from './feedback';

const MIXER = new SubtractiveMixer();

export type ColorMatchPhase = 'placing' | 'mixing' | 'revealed';

/**
 * Active tool. `brush` deposits the selected pigment as the player drags.
 * `knife` injects velocity into the fluid sim without depositing dye —
 * existing paint advects with the velocity field, which the player feels
 * as smearing/mixing. The renderer wires this to the engine's splat path.
 */
export type ColorMatchTool = 'brush' | 'knife';

/**
 * A pigment dollop. Each dollop is one pigment with N stamps; the stamp
 * count IS the gram count the mixer consumes.
 */
export interface ColorMatchDollop {
  readonly pigmentId: string;
  readonly stamps: number;
}

export interface ColorMatchState {
  readonly target: RandomTarget;
  readonly phase: ColorMatchPhase;
  readonly dollops: ReadonlyArray<ColorMatchDollop>;
  /** Final mix hex, set after finalizeMix (phase==='revealed'). */
  readonly swatchedHex: string | null;
  /** 0..100 closeness score, set after finalizeMix. */
  readonly swatchedScore: number | null;
  /** Contextual coaching feedback from feedbackFor; nullable. */
  readonly hint: string | null;
  /** Whether the "compare recipes" overlay is open. */
  readonly showRecipe: boolean;
  /** Total finalized mixes ever; drives the painter-vocab skill tier. */
  readonly mixesCompleted: number;
  /** Index of the last zen-band string used; prevents consecutive repeats. */
  readonly lastZenIndex: number | null;
}

export interface ColorMatchScore {
  readonly mixedHex: string;
  readonly deltaE: number;
  readonly score: number;
}

// ─── helpers ────────────────────────────────────────────────────────────────

function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

/** Derive (pigmentId, grams) inputs from dollops — the mixer's truth view. */
export function mixInputsFromDollops(dollops: ReadonlyArray<ColorMatchDollop>): MixInput[] {
  return dollops
    .filter((d) => d.stamps > 0)
    .map((d) => ({ pigmentId: d.pigmentId, grams: d.stamps }));
}

/**
 * Beer-Lambert truth-K from the current dollop recipe — the absorption
 * coefficient triple that, fed to `engine.homogenize` / `setRecipeTargetK`,
 * makes the visible canvas converge to the analytical SubtractiveMixer
 * color. Returns null when there's nothing to mix.
 */
export function mixedTruthK(state: ColorMatchState): readonly [number, number, number] | null {
  const inputs = mixInputsFromDollops(state.dollops);
  if (inputs.length === 0) return null;
  const lab = MIXER.mix(inputs);
  const hex = labToHex(lab);
  const rgb = hexToRgb(hex);
  const lin = srgbToLinear(rgb);
  const EPS = 1e-6;
  return [
    -Math.log(Math.max(lin.r, EPS)),
    -Math.log(Math.max(lin.g, EPS)),
    -Math.log(Math.max(lin.b, EPS)),
  ] as const;
}

/** Render the dollops as a "PB15:0 60% · PR112 40%" parts string. */
export function recipePartsString(inputs: ReadonlyArray<MixInput>): string {
  const total = inputs.reduce((s, m) => s + m.grams, 0);
  if (total <= 0) return '';
  return inputs
    .slice()
    .sort((a, b) => b.grams - a.grams)
    .map((m) => `${m.pigmentId} ${Math.round((100 * m.grams) / total)}%`)
    .join(' · ');
}

// ─── lifecycle ──────────────────────────────────────────────────────────────

/**
 * Build a fresh ColorMatchState centered on `target`. Used by:
 *   - `initialColorMatchState` (seeded GameMode entrypoint), which generates a
 *     random target then passes it here.
 *   - photo-paint-game and any other consumer that drives the screen with an
 *     externally-supplied target (a snapped photo cluster, a specific
 *     practice color, etc.). The consumer supplies the target; this function
 *     produces the matching initial state.
 *
 * When `prev` is provided, cumulative stats (`mixesCompleted`, `lastZenIndex`)
 * carry over — important for photo-paint-game's card stack, where each card
 * is a new target but the player's session continues.
 */
export function colorMatchStateForTarget(
  target: RandomTarget,
  prev?: ColorMatchState,
): ColorMatchState {
  return {
    target,
    phase: 'placing',
    dollops: [],
    swatchedHex: null,
    swatchedScore: null,
    hint: null,
    showRecipe: false,
    mixesCompleted: prev?.mixesCompleted ?? 0,
    lastZenIndex: prev?.lastZenIndex ?? null,
  };
}

export function initialColorMatchState(seed: number): ColorMatchState {
  return colorMatchStateForTarget(pickRandomAchievableTarget(MIXER, { rng: makeRng(seed) }));
}

/** Implements GameMode.score: meaningful only after phase==='revealed'. */
export function scoreColorMatchState(state: ColorMatchState): ColorMatchScore {
  if (state.phase !== 'revealed' || state.swatchedHex == null || state.swatchedScore == null) {
    return { mixedHex: '#000000', deltaE: 100, score: 0 };
  }
  const mixedLab = hexToLab(state.swatchedHex);
  const targetLab = hexToLab(state.target.hex);
  return {
    mixedHex: state.swatchedHex,
    deltaE: deltaE2000(mixedLab, targetLab),
    score: state.swatchedScore,
  };
}

// ─── reducers (pure) ────────────────────────────────────────────────────────

/**
 * Maximum stamps per pigment in a single mix. Beyond this point further
 * additions don't change the mix character (the ratio dominates) and the
 * recipe display reads as noise ("15× Carbon Black"). Cap at 10.
 */
export const MAX_STAMPS_PER_PIGMENT = 10;

/**
 * Append a stamp to the named pigment's dollop. Accepts both `placing`
 * and `revealed` — the user can keep painting after a reveal and re-mix.
 * Blocked only during the `mixing` stir animation. No-op once the pigment
 * has reached MAX_STAMPS_PER_PIGMENT.
 */
export function addDollopStamp(state: ColorMatchState, pigmentId: string): ColorMatchState {
  if (state.phase === 'mixing') return state;
  const existing = state.dollops.find((d) => d.pigmentId === pigmentId);
  if (existing) {
    if (existing.stamps >= MAX_STAMPS_PER_PIGMENT) return state;
    return {
      ...state,
      dollops: state.dollops.map((d) =>
        d.pigmentId === pigmentId ? { ...d, stamps: d.stamps + 1 } : d,
      ),
    };
  }
  return { ...state, dollops: [...state.dollops, { pigmentId, stamps: 1 }] };
}

/**
 * Begin the mix commit: phase → 'mixing'. Accepts `placing` OR `revealed`
 * (re-mix path). Renderer schedules the reveal via finalizeMix.
 */
export function beginMix(state: ColorMatchState): ColorMatchState {
  if (state.phase === 'mixing') return state;
  const inputs = mixInputsFromDollops(state.dollops);
  if (inputs.length === 0) return state;
  return { ...state, phase: 'mixing' };
}

/**
 * Finalize the mix: compute hex+score+feedback, phase→'revealed'. Bumps
 * mixesCompleted (drives the painter-vocab skill tier) and records
 * lastZenIndex so consecutive zen-band reveals don't repeat the same line.
 */
export function finalizeMix(state: ColorMatchState): ColorMatchState {
  if (state.phase !== 'mixing') return state;
  const inputs = mixInputsFromDollops(state.dollops);
  if (inputs.length === 0) return { ...state, phase: 'placing' };
  const lab = MIXER.mix(inputs);
  const hex = labToHex(lab);
  const targetLab = hexToLab(state.target.hex);
  const dE = deltaE2000(lab, targetLab);
  const score = scoreFromDeltaE(dE);
  const fb = feedbackFor(score, state.target.hex, hex, {
    mixesCompleted: state.mixesCompleted,
    lastZenIndex: state.lastZenIndex,
    mixInputs: inputs,
  });
  return {
    ...state,
    phase: 'revealed',
    swatchedHex: hex,
    swatchedScore: score,
    hint: fb.text,
    mixesCompleted: state.mixesCompleted + 1,
    lastZenIndex: fb.zenIndex ?? state.lastZenIndex,
  };
}

/** Re-roll the target. Resets dollops + reveal state; preserves mixesCompleted + lastZenIndex. */
export function newTarget(state: ColorMatchState, seed: number): ColorMatchState {
  const target = pickRandomAchievableTarget(MIXER, {
    rng: makeRng(seed),
    excludeHex: state.target.hex,
    excludeDeltaE: 12,
  });
  return {
    ...state,
    target,
    phase: 'placing',
    dollops: [],
    swatchedHex: null,
    swatchedScore: null,
    hint: null,
    showRecipe: false,
  };
}

/** Same target, reset dollops + reveal state. Preserves player progression. */
export function tryAgain(state: ColorMatchState): ColorMatchState {
  return {
    ...state,
    phase: 'placing',
    dollops: [],
    swatchedHex: null,
    swatchedScore: null,
    hint: null,
    showRecipe: false,
  };
}

/** Clear dollops (accepts placing OR revealed — clears any in-flight work). */
export function clearDollops(state: ColorMatchState): ColorMatchState {
  if (state.phase === 'mixing') return state;
  return {
    ...state,
    dollops: [],
    phase: 'placing',
    hint: null,
    swatchedHex: null,
    swatchedScore: null,
  };
}

/** Toggle the "your recipe vs target recipe" overlay (only after reveal). */
export function toggleShowRecipe(state: ColorMatchState): ColorMatchState {
  if (state.phase !== 'revealed') return state;
  return { ...state, showRecipe: !state.showRecipe };
}
