/*
 * Public types for the fluid engine.
 *
 * The engine knows nothing about pigments, target colors, scoring, or game
 * state. It accepts plain RGB triples (linear-RGB) and normalized 0..1
 * coordinates. Consumers map their own pigment palette / game logic to these.
 */

import type { FluidConfig } from './config';

export type SplatInput = {
  /** Normalized 0..1 x position, origin top-left (RN gesture-handler convention). */
  x: number;
  /** Normalized 0..1 y position, origin top-left. */
  y: number;
  /** Per-segment delta x in normalized space (used for velocity injection + brush direction). */
  dx: number;
  /** Per-segment delta y in normalized space. */
  dy: number;
  /** Linear-RGB triple. Pre-multiplied by any intensity scaling the consumer wants. */
  color: { r: number; g: number; b: number };
};

export type DiagnosticReport = {
  isWebGL2: boolean;
  formatRGBA: string;
  supportLinearFiltering: boolean;
  simWidth: number;
  simHeight: number;
  dyeWidth: number;
  dyeHeight: number;
};

/**
 * Imperative ref API exposed by `<FluidCanvas ref={...} />`.
 *
 * Consumers call these methods to interact with the running simulation.
 * The engine maintains its own RAF loop; consumers do not drive frames.
 */
export interface FluidEngineHandle {
  /** Apply a single Gaussian splat (velocity + optional dye). */
  splat(input: SplatInput, addDye?: boolean): void;
  /**
   * Apply a line-segment splat between (prevX, prevY) and (x, y).
   * Internally lays N sub-splats along the segment so fast strokes don't pearl.
   * @param addDye  When false, only injects velocity (palette-knife mode).
   */
  splatSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    color: { r: number; g: number; b: number },
    addDye?: boolean,
  ): void;
  /** Wipe both dye and velocity fields. Equivalent to clearing the canvas. */
  clear(): void;
  /** Zero the velocity field. Call on pointer-up so paint stops dead. */
  clearVelocity(): void;
  /** Snapshot of WebGL caps + framebuffer sizes for diagnostics overlays. */
  diagnostics(): DiagnosticReport;
  /**
   * Mutate one or more knobs on the live config (e.g., temporarily set
   * `BRUSH_SHAPE: 0` for a single target-painting pass, then restore).
   * Anything not provided is left untouched.
   */
  setConfig(partial: Partial<FluidConfig>): void;
}
