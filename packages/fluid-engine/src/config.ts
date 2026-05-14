/*
 * Tunable paint-feel configuration for the fluid engine.
 *
 * `PAINT_CONFIG` is the default preset used by `<FluidCanvas>` when no
 * `config` prop is provided. Consumers can pass a partial override or a
 * fully custom `FluidConfig` if they want different behavior.
 *
 * Knob reference (see web-demo/README.md for live tuning):
 *   - VELOCITY_DISSIPATION  high  → paint decelerates fast (sticky)
 *   - DENSITY_DISSIPATION   low   → paint stays where you put it (no fade)
 *   - CURL                  low   → no spontaneous swirling
 *   - MIX_STRENGTH          0..1  → 1 = strict layer, 0.5 = 50-50 wet mix
 *   - DIFFUSION_RATE        0..0.1 → physical pigment-mingling rate per frame
 *   - BRUSH_SHAPE           0..1  → 0 = round Gaussian, 1 = rounded rectangle
 *   - SHEAR_THIN, YIELD_STRESS   → non-Newtonian features (default 0 = off)
 */

export type FluidConfig = {
  SIM_RESOLUTION: number;
  DYE_RESOLUTION: number;
  DENSITY_DISSIPATION: number;
  VELOCITY_DISSIPATION: number;
  PRESSURE: number;
  PRESSURE_ITERATIONS: number;
  CURL: number;
  SPLAT_RADIUS: number;
  SPLAT_FORCE: number;
  // Paint-mixing knobs
  SPLAT_INTENSITY: number; // global multiplier on paint linear-RGB values
  MIX_STRENGTH: number; // 1.0 = strict layer, 0.5 = wet 50-50 mix, near 0 = barely tints
  DIFFUSION_RATE: number; // 0 = no diffusion (pure advection), ~0.04 = paint homogenizes in ~0.5-1s of stirring
  BRUSH_SHAPE: number; // 0 = round Gaussian stamp, 1 = elongated brush/knife stamp
  // Visual knobs
  SHADING_STRENGTH: number; // 0 = flat paint, 1 = full wet-look diffuse highlight
  EDGE_CLARITY: number; // 0 = soft Gaussian/advected edges, 1 = crisp anti-aliased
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
  DENSITY_DISSIPATION: 0,
  VELOCITY_DISSIPATION: 2.5,
  PRESSURE: 0.8,
  PRESSURE_ITERATIONS: 20,
  CURL: 0,
  SPLAT_RADIUS: 0.18,
  SPLAT_FORCE: 2300,
  SPLAT_INTENSITY: 1.0,
  MIX_STRENGTH: 0.15,
  DIFFUSION_RATE: 0.04,
  BRUSH_SHAPE: 1.0,
  SHADING_STRENGTH: 1.0,
  EDGE_CLARITY: 1.0,
  WET_SHEEN: 0.2,
  SHEAR_THIN: 0,
  YIELD_STRESS: 0,
  IDLE_FREEZE_MS: 200,
};
