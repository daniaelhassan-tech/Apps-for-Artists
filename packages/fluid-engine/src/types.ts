/*
 * Public types for the fluid engine.
 *
 * The engine knows nothing about pigments-as-names, target colors, scoring, or
 * game state. It accepts linear-RGB triples (legacy) or registered pigment IDs
 * plus normalized 0..1 coordinates. Consumers map their own pigment palette
 * to these.
 */

export type SplatInput = {
  /** Normalized 0..1 x position, origin top-left (RN gesture-handler convention). */
  x: number;
  /** Normalized 0..1 y position, origin top-left. */
  y: number;
  /** Per-segment delta x in normalized space (used for velocity injection). */
  dx: number;
  /** Per-segment delta y in normalized space. */
  dy: number;
  /** Linear-RGB triple. Pre-multiplied by any intensity scaling the consumer wants. */
  color: { r: number; g: number; b: number };
};

/**
 * Splat input keyed by pigmentId (returned from `registerPigment`).
 * Avoids the per-splat color-hash lookup that the back-compat `splat()` path
 * does. Prefer this for new code.
 */
export type SplatPigmentInput = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  pigmentId: number;
  /** Particle emission count for this splat. Defaults to config.PARTICLES_PER_SPLAT. */
  count?: number;
};

export type DiagnosticReport = {
  isWebGL2: boolean;
  formatRGBA: string;
  supportLinearFiltering: boolean;
  simWidth: number;
  simHeight: number;
  depositionWidth: number;
  depositionHeight: number;
  /** Total slots in the particle ring buffer. */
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
 * The engine maintains its own RAF loop; consumers do not drive frames.
 */
export interface FluidEngineHandle {
  /**
   * Register a pigment by its linear-RGB color. Returns a stable integer ID
   * to pass to subsequent `splatPigment` calls. Idempotent: re-registering
   * the same color returns the existing ID.
   */
  registerPigment(rgb: { r: number; g: number; b: number }): number;
  /** Apply a single splat (velocity + optional pigment emission). Back-compat color form. */
  splat(input: SplatInput, addDye?: boolean): void;
  /** Direct pigment splat — caller has already registered the pigment. */
  splatPigment(input: SplatPigmentInput, addDye?: boolean): void;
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
  /** Direct pigment-ID segment splat. Pair with `splatPigment` for new code paths. */
  splatPigmentSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    pigmentId: number,
    addDye?: boolean,
  ): void;
  /** Wipe pigment + velocity. Equivalent to clearing the canvas. */
  clear(): void;
  /** Zero the velocity field. Call on pointer-up so paint stops dead. */
  clearVelocity(): void;
  /** Snapshot of WebGL caps + framebuffer sizes for diagnostics overlays. */
  diagnostics(): DiagnosticReport;
}
