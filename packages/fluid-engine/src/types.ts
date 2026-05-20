/*
 * Public types for the fluid engine.
 *
 * The engine speaks normalized 0..1 coordinates plus either a linear-RGB color
 * (back-compat) or a pigment ID (preferred for hot paths after registration).
 * It knows nothing about palettes, target colors, scoring, or game state.
 */

import type { FluidConfig, Phase } from './config';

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

/**
 * Splat input keyed by pigmentId (returned from `registerPigment`).
 * Avoids the per-splat color-hash lookup that the back-compat `splat()` path
 * incurs. Prefer this for hot input handlers (e.g., pointermove).
 */
export type SplatPigmentInput = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  pigmentId: number;
  /** Override particle emission count. Defaults to config.PARTICLES_PER_SPLAT. */
  count?: number;
};

export type DiagnosticReport = {
  isWebGL2: boolean;
  formatRGBA: string;
  supportLinearFiltering: boolean;
  simWidth: number;
  simHeight: number;
  /** Persistent paint canvas width (named dye* for back-compat with old consumers). */
  dyeWidth: number;
  /** Persistent paint canvas height (named dye* for back-compat with old consumers). */
  dyeHeight: number;
  /** Ring-buffer pool capacity. */
  particleCount: number;
  /** CPU-tracked approximate count of mass-bearing particles. Lossy. */
  approxLiveParticles: number;
  /** How many pigments have been registered (cap: PigmentRegistry.MAX_PIGMENTS). */
  pigmentsRegistered: number;
};

/**
 * Imperative ref API exposed by `<FluidCanvas ref={...} />`.
 *
 * Consumers call these methods to interact with the running simulation.
 * The canvas owns the RAF loop; consumers do not drive frames.
 */
export interface FluidEngineHandle {
  /**
   * Register a pigment by its linear-RGB color. Returns a stable integer ID
   * to pass to subsequent `splatPigment` calls. Idempotent: re-registering
   * the same color (to 4 decimal places) returns the existing ID.
   *
   * Register your palette once at mount, not per-splat — the registry caps
   * at 64 entries.
   */
  registerPigment(rgb: { r: number; g: number; b: number }): number;

  /** Apply a single splat (velocity + optional pigment emission). Back-compat color form. */
  splat(input: SplatInput, addDye?: boolean): void;

  /**
   * Direct pigment splat — caller has already registered the pigment.
   * Faster than `splat({color})` for hot pointer-event handlers.
   */
  splatPigment(input: SplatPigmentInput, addDye?: boolean): void;

  /**
   * Apply a line-segment splat between (prevX, prevY) and (x, y).
   * Internally lays N sub-splats along the segment so fast strokes don't pearl.
   * @param addDye  When false, knife mode: velocity-only + the next step()
   *                advects the persistent canvas (smear).
   */
  splatSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    color: { r: number; g: number; b: number },
    addDye?: boolean,
  ): void;

  /** Pigment-ID segment splat. Pair with `splatPigment` for new code paths. */
  splatPigmentSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    pigmentId: number,
    addDye?: boolean,
  ): void;

  /** Wipe paint canvas + particle mass + velocity. Equivalent to clearing the canvas. */
  clear(): void;

  /** Zero the velocity field. Call on pointer-up so paint stops dead. */
  clearVelocity(): void;

  /**
   * Merge a partial config into the live config. Mutates in place, so the
   * change takes effect on the next frame without remounting the canvas.
   * Used by the dev panel for live tweaking and by `setPhase` internally.
   */
  updateConfig(partial: Partial<FluidConfig>): void;

  /**
   * Switch the fluid-sim "phase" — `mix` damps velocity coupling and knife
   * smear so the canvas reads as realistic pigment stacking; `play` restores
   * full fluid drama for swishing an already-mixed color around. The mode
   * uses this on the fully-mix → reveal transition.
   */
  setPhase(phase: Phase): void;

  /**
   * Toggle whether ANY new pigment K is added to the canvas. When off:
   *   - New brush/segment splats inject velocity only (no particles emit).
   *   - Already-alive particles stop depositing into the paint canvas.
   * Velocity is still injected on splats, so gestures keep moving paint.
   *
   * Use cases:
   *   - Play phase: user swishes the homogenized mix without re-painting.
   *   - Knife/mixing tool: stops particles from re-dumping original-color K
   *     into the canvas during the smear, which otherwise fights the mix.
   */
  setPigmentEmission(enabled: boolean): void;

  /**
   * Snap every painted pixel of the persistent canvas to a uniform absorption
   * coefficient `targetK = [-log(R), -log(G), -log(B)]` from a linear-RGB
   * truth color. The Beer-Lambert resolve then produces the analytical mixer
   * color uniformly across the painted region. Used on "fully mix" to align
   * the visible canvas with the SubtractiveMixer truth.
   */
  homogenize(targetK: readonly [number, number, number]): void;

  /**
   * Set the analytical truth-K for the current recipe. As the user drags the
   * knife around with `RECIPE_PULL > 0`, painted pixels are lerped toward
   * this K every frame, so the visible canvas continuously converges to the
   * analytical mix as the user mixes. Pass `null` to disable the pull.
   */
  setRecipeTargetK(targetK: readonly [number, number, number] | null): void;

  /** Snapshot of WebGL caps + framebuffer sizes for diagnostics overlays. */
  diagnostics(): DiagnosticReport;
}
