/*
 * Color-match game state machine, ported from apps/mobile/App.tsx@33d7ead
 * (the deleted Skia Screen()). Only the *logic* is ported — Skia visual
 * primitives are replaced by FluidCanvas in ColorMatchScreen.tsx.
 *
 * Phases:
 *   placing  — player taps pigments to add dollops; no score visible.
 *   mixing   — knife committed; brief stir transition.
 *   revealed — final mix laid down, score + hint shown, recipe-compare
 *              toggle available. Pigments + knife disabled until reset.
 *
 * Score is intentionally NOT computed during `placing`. The user explicitly
 * commits by tapping the knife, the canvas stirs, and the score reveals.
 */

import {
  deltaE2000,
  hexToLab,
  labToHex,
  pickRandomAchievableTarget,
  scoreFromDeltaE,
  SubtractiveMixer,
  suggestHintForMix,
  type MixInput,
  type RandomTarget,
} from '@afa/color-engine';

const MIXER = new SubtractiveMixer();

export type Phase = 'placing' | 'mixing' | 'revealed';

/**
 * A pigment dollop. Each dollop is one pigment with N stamps; the stamp
 * count IS the gram count the mixer consumes. Each tap on a pigment swatch
 * appends a stamp.
 */
export interface Dollop {
  readonly pigmentId: string;
  readonly stamps: number;
}

export interface ColorMatchState {
  readonly target: RandomTarget;
  readonly phase: Phase;
  readonly dollops: ReadonlyArray<Dollop>;
  /** Final mix hex, set after stir completes (phase==='revealed'). */
  readonly swatchedHex: string | null;
  /** 0..100 closeness score, set after stir completes. */
  readonly swatchedScore: number | null;
  /** Contextual coaching hint from suggestHintForMix; nullable. */
  readonly hint: string | null;
  /** Whether the "compare recipes" overlay is open. */
  readonly showRecipe: boolean;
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

/** Derive (pigmentId, grams) inputs from dollops — the engine's truth view. */
export function mixInputsFromDollops(dollops: ReadonlyArray<Dollop>): MixInput[] {
  return dollops
    .filter((d) => d.stamps > 0)
    .map((d) => ({ pigmentId: d.pigmentId, grams: d.stamps }));
}

// ─── lifecycle ──────────────────────────────────────────────────────────────

export function initialState(seed: number): ColorMatchState {
  const target = pickRandomAchievableTarget(MIXER, { rng: makeRng(seed) });
  return {
    target,
    phase: 'placing',
    dollops: [],
    swatchedHex: null,
    swatchedScore: null,
    hint: null,
    showRecipe: false,
  };
}

/** GameMode.score: only meaningful after phase==='revealed'. */
export function scoreState(state: ColorMatchState): ColorMatchScore {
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

// ─── actions (pure reducers) ────────────────────────────────────────────────

/** Append a stamp to the named pigment's dollop. No-op outside placing. */
export function addDollopStamp(state: ColorMatchState, pigmentId: string): ColorMatchState {
  if (state.phase !== 'placing') return state;
  const existing = state.dollops.find((d) => d.pigmentId === pigmentId);
  if (existing) {
    return {
      ...state,
      dollops: state.dollops.map((d) =>
        d.pigmentId === pigmentId ? { ...d, stamps: d.stamps + 1 } : d,
      ),
    };
  }
  return { ...state, dollops: [...state.dollops, { pigmentId, stamps: 1 }] };
}

/** Begin the mix commit: phase→'mixing'. Caller schedules the reveal. */
export function beginMix(state: ColorMatchState): ColorMatchState {
  if (state.phase !== 'placing') return state;
  const inputs = mixInputsFromDollops(state.dollops);
  if (inputs.length === 0) return state;
  return { ...state, phase: 'mixing' };
}

/** Finalize the mix: compute hex+score+hint, phase→'revealed'. */
export function finalizeMix(state: ColorMatchState): ColorMatchState {
  if (state.phase !== 'mixing') return state;
  const inputs = mixInputsFromDollops(state.dollops);
  if (inputs.length === 0) return { ...state, phase: 'placing' };
  const lab = MIXER.mix(inputs);
  const hex = labToHex(lab);
  const targetLab = hexToLab(state.target.hex);
  const dE = deltaE2000(lab, targetLab);
  const score = scoreFromDeltaE(dE);
  const hint = suggestHintForMix(state.target.hex, state.target.recipe, inputs, MIXER);
  return {
    ...state,
    phase: 'revealed',
    swatchedHex: hex,
    swatchedScore: score,
    hint,
  };
}

/** Re-roll the target. Resets all reveal state. */
export function newTarget(state: ColorMatchState, seed: number): ColorMatchState {
  const target = pickRandomAchievableTarget(MIXER, {
    rng: makeRng(seed),
    excludeHex: state.target.hex,
    excludeDeltaE: 12,
  });
  return {
    target,
    phase: 'placing',
    dollops: [],
    swatchedHex: null,
    swatchedScore: null,
    hint: null,
    showRecipe: false,
  };
}

/** Same target, reset dollops + reveal state. */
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

/** Clear dollops (only meaningful during placing). */
export function clearDollops(state: ColorMatchState): ColorMatchState {
  if (state.phase !== 'placing') return state;
  return { ...state, dollops: [] };
}

/** Toggle the "your recipe vs target recipe" overlay (only after reveal). */
export function toggleShowRecipe(state: ColorMatchState): ColorMatchState {
  if (state.phase !== 'revealed') return state;
  return { ...state, showRecipe: !state.showRecipe };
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
