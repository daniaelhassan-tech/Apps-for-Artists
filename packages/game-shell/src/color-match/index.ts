/*
 * Color-match game engine — pure TypeScript, no React, no rendering.
 *
 * Owns: the state machine (phase, dollops, swatched, hint, showRecipe),
 * pure reducers, target generation, analytical scoring (deltaE2000 +
 * scoreFromDeltaE via @afa/color-engine), hint generation. The mode
 * package (modes/color-match) wires this engine to a renderer
 * (@afa/fluid-engine via <FluidCanvas>) and the UI surface.
 *
 * Phases:
 *   placing  — player adds dollops; no score visible.
 *   mixing   — knife committed; brief stir transition. The renderer
 *              chooses how long; the engine doesn't time-step itself.
 *   revealed — final mix laid down, score + hint shown, recipe-compare
 *              toggle available. Pigments + knife disabled until reset.
 *
 * Score is intentionally NOT computed during `placing`. The user
 * explicitly commits by tapping the knife → renderer animates the stir
 * → renderer calls finalizeMix → score reveals.
 *
 * This module is renderer-agnostic. The mode package decides how to
 * deposit pigment visually (FluidCanvas, Skia, 2D canvas, …); this
 * engine only cares about the *recipe* the player accumulates.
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
  suggestHintForMix,
  type LinearRGB,
  type MixInput,
  type RandomTarget,
} from '@afa/color-engine';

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

/** Derive (pigmentId, grams) inputs from dollops — the mixer's truth view. */
export function mixInputsFromDollops(dollops: ReadonlyArray<ColorMatchDollop>): MixInput[] {
  return dollops
    .filter((d) => d.stamps > 0)
    .map((d) => ({ pigmentId: d.pigmentId, grams: d.stamps }));
}

/**
 * Compute the analytical SubtractiveMixer truth color for the current dollops
 * as a linear-RGB triple. Returns null when no dollops are present. Used by
 * the renderer to feed `engine.setRecipeTargetK()` so the canvas can pull
 * toward the analytical mix during knife strokes.
 */
export function currentMixLinearRgb(state: ColorMatchState): LinearRGB | null {
  const inputs = mixInputsFromDollops(state.dollops);
  if (inputs.length === 0) return null;
  const lab = MIXER.mix(inputs);
  const hex = labToHex(lab);
  return srgbToLinear(hexToRgb(hex));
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

export function initialColorMatchState(seed: number): ColorMatchState {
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

/** Begin the mix commit: phase→'mixing'. Renderer schedules the reveal. */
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
