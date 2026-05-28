/*
 * Public types for the fluid engine.
 *
 * The engine speaks normalized 0..1 coordinates plus either a linear-RGB color
 * (back-compat) or a pigment ID (preferred for hot paths after registration).
 * It knows nothing about palettes, target colors, scoring, or game state.
 */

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

  /** Snapshot of WebGL caps + framebuffer sizes for diagnostics overlays. */
  diagnostics(): DiagnosticReport;

  /**
   * Mutate the live config in-place. Only draw-time knobs (SPLAT_RADIUS,
   * SPLAT_INTENSITY, SEGMENT_PARTICLES_PER_SUBSAMPLE, VELOCITY_DISSIPATION,
   * SPRITE_PX, MASS_DECAY, etc.) take effect immediately. Init-time knobs
   * (SIM_RESOLUTION, DYE_RESOLUTION, MAX_PARTICLES) are baked into FBOs at
   * mount — pass those via the `<FluidCanvas config={...}>` prop.
   */
  setConfig(partial: Partial<import('./config').FluidConfig>): void;
}
