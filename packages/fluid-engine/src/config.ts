/*
 * Tunable paint-feel configuration for the fluid engine.
 *
 * `PAINT_CONFIG` is the default preset used by `<FluidCanvas>` when no
 * `config` prop is provided. Consumers can pass a partial override or a
 * fully custom `FluidConfig` if they want different behavior.
 *
 * Knob reference (see web-demo/README.md for live tuning):
 *   - VELOCITY_DISSIPATION  high  → paint decelerates fast (sticky)
 *   - CURL                  low   → no spontaneous swirling
 *   - SHEAR_THIN, YIELD_STRESS   → non-Newtonian features (default 0 = off)
 *
 * Particle pigment knobs (Stage 1 of the pigment-particle refactor — see
 * docs/architecture-review-2026-05-14.md context):
 *   - MAX_PARTICLES         total GPU particle pool size (must be a perfect square)
 *   - PARTICLES_PER_SPLAT   point splat emission count
 *   - SEGMENT_PARTICLES_PER_SUBSAMPLE  per sub-step in splatPigmentSegment
 *   - MASS_DECAY            mass *= exp(-MASS_DECAY * dt) — controls fade
 *   - SPRITE_PX             base point-sprite size; clamped at 64 in shader
 *   - ABSORB_SCALE          Beer-Lambert absorption multiplier at render
 *   - OPACITY_K             thickness → alpha curve: a = 1 - exp(-T*OPACITY_K)
 *
 * Ring-wrap invariant (asserted in ParticleSystem):
 *   MAX_PARTICLES / (peak emission per frame at 60Hz) ≥ visible lifetime
 *
 * Default math: peak = max(PARTICLES_PER_SPLAT, 32 * SEGMENT_PARTICLES_PER_SUBSAMPLE)
 *                    = max(64, 32*16) = 512 particles/frame
 *               wrap = 65536 / 512 = 128 frames ≈ 2.13s @ 60Hz
 *               visible_lifetime ≈ ln(threshold)/(-MASS_DECAY); with threshold=0.05
 *                 and MASS_DECAY=1.4, visible_lifetime ≈ 2.14s. Just fits.
 *   If you raise PARTICLES_PER_SPLAT or lower MASS_DECAY, also raise MAX_PARTICLES.
 */

export type FluidConfig = {
  SIM_RESOLUTION: number;
  DYE_RESOLUTION: number;
  VELOCITY_DISSIPATION: number;
  PRESSURE: number;
  PRESSURE_ITERATIONS: number;
  CURL: number;
  SPLAT_RADIUS: number;
  SPLAT_FORCE: number;
  // Paint-mixing knobs
  SPLAT_INTENSITY: number; // global multiplier on paint linear-RGB values
  // Particle pigment system
  MAX_PARTICLES: number;
  PARTICLES_PER_SPLAT: number;
  SEGMENT_PARTICLES_PER_SUBSAMPLE: number;
  MASS_DECAY: number;
  SPRITE_PX: number;
  ABSORB_SCALE: number;
  OPACITY_K: number;
  // Visual knobs
  SHADING_STRENGTH: number; // 0 = flat paint, 1 = full wet-look diffuse highlight
  WET_SHEEN: number; // 0 = matte, ~1 = glossy specular highlight
  // Non-Newtonian rheology (default 0 = pure Newtonian)
  SHEAR_THIN: number; // bonus dissipation at rest (heavy-body acrylic feel)
  YIELD_STRESS: number; // Bingham plastic: min force to inject velocity
  // Lifecycle
  IDLE_FREEZE_MS: number; // ms of no input before sim auto-pauses ("paint settles")
};

export const PAINT_CONFIG: FluidConfig = {
  SIM_RESOLUTION: 512,
  DYE_RESOLUTION: 1024,
  VELOCITY_DISSIPATION: 5.2,
  PRESSURE: 0.8,
  PRESSURE_ITERATIONS: 20,
  CURL: 0,
  SPLAT_RADIUS: 0.18,
  SPLAT_FORCE: 4600,
  SPLAT_INTENSITY: 1.0,
  // Particle defaults — see ring-wrap invariant comment at top.
  MAX_PARTICLES: 65536, // 256x256
  PARTICLES_PER_SPLAT: 64,
  SEGMENT_PARTICLES_PER_SUBSAMPLE: 16,
  MASS_DECAY: 1.4, // ~2.1s visible lifetime to mass=0.05
  SPRITE_PX: 32,
  ABSORB_SCALE: 6.0,
  OPACITY_K: 4.0,
  SHADING_STRENGTH: 1.0,
  WET_SHEEN: 0.2,
  SHEAR_THIN: 0,
  YIELD_STRESS: 0,
  IDLE_FREEZE_MS: 200,
};
