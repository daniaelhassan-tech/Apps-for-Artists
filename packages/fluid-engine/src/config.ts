/*
 * Tunable paint-feel configuration for the fluid engine.
 *
 * `PAINT_CONFIG` is the default preset used by `<FluidCanvas>` when no
 * `config` prop is provided. Consumers can pass a partial override or a
 * fully custom `FluidConfig` if they want different behavior.
 *
 * Knob reference:
 *
 *   Velocity solver (unchanged from pre-hybrid pipeline)
 *   - VELOCITY_DISSIPATION     high → paint decelerates fast (sticky)
 *   - CURL                     low  → no spontaneous swirling (paint, not smoke)
 *   - PRESSURE_ITERATIONS      ~20  → incompressibility / smear feel
 *   - SPLAT_FORCE              velocity push per pointer event
 *   - SHEAR_THIN, YIELD_STRESS non-Newtonian features (default 0)
 *
 *   Particle pigment (hybrid pipeline)
 *   - MAX_PARTICLES            ring-buffer pool size (must be a perfect square)
 *   - PARTICLES_PER_SPLAT      emission count per tap (point splat)
 *   - SEGMENT_PARTICLES_PER_SUBSAMPLE  emission per sub-sample in a drag segment
 *   - MASS_DECAY               particle deposit fade rate (per-particle, NOT canvas)
 *   - SPRITE_PX                base point-sprite size in deposit pass
 *   - PARTICLE_VELOCITY_GAIN   0 = paint static, 1 = full fluid coupling
 *   - SPLAT_INTENSITY          initial mass per emitted particle
 *
 *   Display (Beer-Lambert resolve)
 *   - ABSORB_SCALE             Beer-Lambert exponent multiplier (saturation)
 *   - OPACITY_K                thickness → alpha curve (1 - exp(-T * OPACITY_K))
 *   - SHADING_STRENGTH         0 = flat, 1 = full wet-look diffuse highlight
 *   - WET_SHEEN                Blinn-Phong specular on thickness gradient
 *
 *   Knife mode
 *   - KNIFE_SMEAR_GAIN         when splat(addDye=false) fires, the next step()
 *                              advects the persistent paint canvas by velocity
 *                              with this multiplier on dt. 0 disables.
 *
 *   Legacy knobs preserved for type compatibility with prior consumers; they
 *   no longer affect the hybrid pipeline. Marked below.
 */

export type FluidConfig = {
  // ─── Velocity solver ───
  SIM_RESOLUTION: number;
  /** Persistent paint-canvas resolution (named DYE_* for backward type compat). */
  DYE_RESOLUTION: number;
  VELOCITY_DISSIPATION: number;
  PRESSURE: number;
  PRESSURE_ITERATIONS: number;
  CURL: number;
  SPLAT_RADIUS: number;
  SPLAT_FORCE: number;
  // Non-Newtonian rheology (default 0 = pure Newtonian)
  SHEAR_THIN: number;
  YIELD_STRESS: number;
  /**
   * Alpha-weighted velocity drag. When > 0, the velocity field decays faster
   * in pixels where paint thickness is high — thicker piles of paint resist
   * being pushed around, mimicking heavy-body acrylic / Bingham-plastic feel
   * without a full SPH solve. Applied during the knife-smear paint-canvas
   * advection (where the local alpha is meaningful); has no effect on the
   * velocity self-advection pass (paint thickness isn't sampled there).
   *
   * Recommended exploration range: 0–4. Above ~6 the knife stops moving
   * paint at all in dense regions.
   */
  THICKNESS_DRAG: number;
  /**
   * Per-frame fraction by which painted pixels lerp their K toward an
   * externally-set analytical truth color (`setRecipeTargetK`). Only applied
   * during active knife smear — the brush stays a pure-pigment deposit.
   *
   * Effect: as the user drags the knife around with a recipe of multiple
   * pigments, the visible canvas converges over time to the SubtractiveMixer
   * truth color for that recipe. Drag long enough and the mix is
   * indistinguishable from pressing "fully mix." Set 0 to disable.
   *
   * Recommended range: 0–0.15 per frame (≈ full convergence in 0.5–5s).
   */
  RECIPE_PULL: number;
  /**
   * Per-frame fraction by which painted pixels lerp their K toward the
   * mass-weighted subtractive K-average of paint in an 8-tap disc around the
   * pixel — but only at pixels under active knife motion (same velocity gate
   * as recipe-pull). This is the "knife picks up paint and deposits it back
   * closer to the mixed color" mechanic: chemically correct subtractive
   * mixing of paint actually under the blade, separate from recipe-pull
   * (which biases toward an externally-set analytical truth).
   *
   * Brush strokes never trigger this branch, so adding paint stays a pure-
   * pigment deposit. Set 0 to disable; ~0.25 gives a visible streaky mix
   * after 5–10 passes of the knife.
   */
  KNIFE_MIX_RATE: number;
  /**
   * Per-pixel streak amplitude on the knife-mix rate. At 0 the mix rate is
   * uniform across the knife footprint (every touched pixel mixes equally).
   * At 1 some pixels mix at zero rate and others at full rate, producing
   * visible streaks where the knife passed unevenly. Tunes how "mottled"
   * the local mix reads vs. a smooth wash. ~0.4 reads as palette-knife
   * variance without looking noisy.
   */
  KNIFE_MIX_STREAK: number;
  /**
   * Length of the knife-mix sample kernel in UV units. The kernel is a 1D line
   * oriented PERPENDICULAR to local motion — i.e., it samples paint to the
   * left and right of the blade direction, not in front of or behind it.
   * Larger values = longer "edge" = mixing spans more of the knife's width
   * per frame. ~0.05 ≈ 50 px at 1024 dye resolution.
   */
  KNIFE_MIX_LENGTH: number;
  /**
   * Amplitude of the multi-scale value noise added to the surface heightfield
   * used for shading and sheen. 0 disables (pure sqrt heightfield); ~0.4–0.6
   * gives palette-knife "mountain" texture with peaks-and-valleys in dense
   * piles. Amplitude scales with local thickness — thin films stay smooth.
   */
  HEIGHT_NOISE: number;

  // ─── Particle pigment system ───
  /** Initial mass deposited per emitted particle. */
  SPLAT_INTENSITY: number;
  /** Ring-buffer pool size (perfect square required: state texture is sqrt × sqrt). */
  MAX_PARTICLES: number;
  /** Particles emitted per single splat (tap). */
  PARTICLES_PER_SPLAT: number;
  /** Particles emitted per sub-sample inside a drag segment. */
  SEGMENT_PARTICLES_PER_SUBSAMPLE: number;
  /**
   * Per-particle mass decay (`mass *= exp(-MASS_DECAY * dt)`). Must be > 0
   * so per-particle total deposit is bounded over its lifetime; the canvas
   * is persistent regardless — visible paint never fades.
   */
  MASS_DECAY: number;
  /** Base point-sprite size in the deposit pass; vertex shader clamps to [1,64]. */
  SPRITE_PX: number;
  /** 0 = particles ignore velocity (pure stamping); 1 = full coupling. */
  PARTICLE_VELOCITY_GAIN: number;

  // ─── Display (Beer-Lambert resolve) ───
  /** Beer-Lambert absorption multiplier at display. 1.0 recovers the masstone. */
  ABSORB_SCALE: number;
  /** Thickness → alpha curve. Higher = thin paint reads as opaque sooner. */
  OPACITY_K: number;
  SHADING_STRENGTH: number;
  WET_SHEEN: number;

  // ─── Knife smear ───
  /** Multiplier on dt for the paint-canvas advection during knife strokes. 0 = no smear. */
  KNIFE_SMEAR_GAIN: number;

  // ─── Lifecycle ───
  IDLE_FREEZE_MS: number;

  // ─── Legacy knobs (preserved for type compat; no effect on hybrid pipeline) ───
  /** @deprecated The persistent paint canvas doesn't fade. Per-particle decay is `MASS_DECAY`. */
  DENSITY_DISSIPATION: number;
  /** @deprecated Mixing happens via additive K accumulation; no per-splat mix knob. */
  MIX_STRENGTH: number;
  /** @deprecated Pigment homogenization is implicit in additive K averaging on the canvas. */
  DIFFUSION_RATE: number;
  /** @deprecated Brush stamp shape now comes from particle disk + knife anisotropy. */
  BRUSH_SHAPE: number;
  /** @deprecated Alpha clarity is now part of the Beer-Lambert resolve. */
  EDGE_CLARITY: number;
};

export const PAINT_CONFIG: FluidConfig = {
  // Velocity solver
  SIM_RESOLUTION: 512,
  DYE_RESOLUTION: 1024,
  VELOCITY_DISSIPATION: 2.5,
  PRESSURE: 0.8,
  PRESSURE_ITERATIONS: 20,
  CURL: 0,
  SPLAT_RADIUS: 0.18,
  // Stronger velocity injection per stroke — the higher force combined
  // with the rheology preset (lower VELOCITY_DISSIPATION, yield gating)
  // gives the knife real range to push paint around.
  SPLAT_FORCE: 4500,
  SHEAR_THIN: 0,
  YIELD_STRESS: 0,
  THICKNESS_DRAG: 0,
  RECIPE_PULL: 0,
  KNIFE_MIX_RATE: 0,
  KNIFE_MIX_STREAK: 0,
  KNIFE_MIX_LENGTH: 0,
  HEIGHT_NOISE: 0,

  // Particle pigment — "loaded brush" defaults (lots of paint per stroke).
  SPLAT_INTENSITY: 1.85,
  MAX_PARTICLES: 262144, // 512×512
  PARTICLES_PER_SPLAT: 256,
  SEGMENT_PARTICLES_PER_SUBSAMPLE: 72,
  // Per-particle mass decay. `mass *= exp(-MASS_DECAY * dt)` each frame, so a
  // particle's *lifetime* total deposit is bounded at `SPLAT_INTENSITY /
  // MASS_DECAY`. Without this (decay = 0) every particle keeps dumping at
  // full mass for its entire ring-buffer lifetime — meaning paint piles up
  // in the same pixel for seconds after your finger left it. That's NOT
  // conservation of mass; that's unbounded over-deposit.
  // The CANVAS is the conservation buffer (purely additive, never decays).
  // Each particle drops a finite load into the canvas and then sits inert.
  MASS_DECAY: 1.0,
  SPRITE_PX: 6,
  PARTICLE_VELOCITY_GAIN: 0.15,

  // Display
  ABSORB_SCALE: 1.0,
  OPACITY_K: 1.5,
  SHADING_STRENGTH: 1.0,
  WET_SHEEN: 0.2,

  // Knife smear
  KNIFE_SMEAR_GAIN: 1.0,

  // Lifecycle
  IDLE_FREEZE_MS: 200,

  // Legacy knobs — kept for type compat with consumers that still set them.
  DENSITY_DISSIPATION: 0,
  MIX_STRENGTH: 0.15,
  DIFFUSION_RATE: 0,
  BRUSH_SHAPE: 1.0,
  EDGE_CLARITY: 1.0,
};

/**
 * Phase of the painting experience. Drives which preset is layered on top of
 * the base config:
 *
 *   - `add`   — tuning-only target for the splat moment (tap to deposit
 *               pigment). Lets us shape SPLAT_*, PARTICLE_VELOCITY_GAIN,
 *               MASS_DECAY, SPRITE_PX independently of the knife-smear feel
 *               that lives in `mix`. Real gameplay still uses `mix`; this
 *               phase is reachable only via the dev-panel pill until
 *               splat(addDye=true) is auto-routed in a follow-up.
 *   - `mix`   — adding and mixing pigment. Damp the fluid sim so the visible
 *               canvas reads as real pigment stacking (Beer-Lambert resolve
 *               of accumulated K). Velocity coupling and knife smear are
 *               near-zero; what you see is what the analytical SubtractiveMixer
 *               would compute. This is the default.
 *   - `play`  — after the user finishes mixing (canvas homogenized to the
 *               truth color). Full fluid drama restored; new pigment emission
 *               is gated off so the user is moving an already-mixed color
 *               rather than depositing fresh pigment.
 */
export type Phase = 'add' | 'mix' | 'play';

/**
 * Preset deltas applied on top of `PAINT_CONFIG` when the phase changes. Only
 * the fluid-sim knobs that affect "visible drama vs. realistic stacking" are
 * touched here; everything else inherits from the base config.
 */
export const MIX_PRESET: Partial<FluidConfig> = {
  // Responsive baseline: every knob below sits in a range where the
  // system is actively expressing physics, so slider tweaks visibly
  // change the feel instead of getting absorbed into a damped regime.
  // Previous tuning had VELOCITY_DISSIPATION=3.8 / SHEAR_THIN=11 /
  // YIELD_STRESS=260 — velocity died in ~40ms and most strokes didn't
  // clear the yield gate, so the engine was effectively muted.

  // Particles ride velocity enough that SHEAR_THIN and THICKNESS_DRAG
  // are visibly felt during normal painting. Stamps still land roughly
  // where placed for the realistic-stacking read.
  PARTICLE_VELOCITY_GAIN: 0.08,
  // Moderate knife smear gain. Combined with the rheology gates below
  // (high yield + high shear-thin + high thickness drag), paint resists
  // most casual nudges but flows under a real knife stroke.
  KNIFE_SMEAR_GAIN: 0.85,
  // Modest dissipation: velocity persists long enough through a stroke
  // for the knife to build motion, fast enough that paint stops promptly
  // on release.
  VELOCITY_DISSIPATION: 1.6,
  // Heavy-body acrylic paste rheology — knife-mix and recipe-pull carry
  // chemistry independent of advection, so rheology is free to be paste-like.
  // High SHEAR_THIN: very strong thickening at low speed (paint locks up
  // when not being actively worked). High YIELD_STRESS: only deliberate
  // pressure moves paint. High THICKNESS_DRAG: thicker piles resist harder.
  SHEAR_THIN: 17,
  YIELD_STRESS: 170,
  THICKNESS_DRAG: 2.3,
  // Per-frame pull toward the analytical SubtractiveMixer truth. Held very
  // low — the knife-mix below carries virtually all the chemistry, with
  // RECIPE_PULL just adding a quiet long-tail drift toward truth so an
  // unstirred region eventually converges.
  RECIPE_PULL: 0.02,
  // Knife-mediated local subtractive blend: under the moving knife, paint
  // mixes toward its neighborhood K-average with streak variance. The
  // chemical mixing event in this engine — paint at rest does NOT mix
  // (no diffusion), only paint the knife is currently touching.
  KNIFE_MIX_RATE: 0.44,
  KNIFE_MIX_STREAK: 0.82,
  // Knife-mix kernel length, in UV units. ≈ 115 px at 1024 dye resolution —
  // sampled along the perpendicular-to-motion axis, so mixing reads as
  // streaks along the blade edge instead of a diffusion halo. Longer here
  // gives a more authoritative "the whole edge mixes" feel than the initial
  // 50 px starting point.
  KNIFE_MIX_LENGTH: 0.115,
  // Aggressive per-particle mass decay to limit canvas "memory" — total
  // deposit per particle is bounded at SPLAT_INTENSITY / MASS_DECAY, so
  // higher decay means each stroke adds less cumulative K to the canvas.
  // The canvas itself never fades (additive conservation buffer), but
  // this keeps repeat strokes from saturating the canvas opaque.
  MASS_DECAY: 3.4,
  // Pronounced wet-look specular highlight on thickness gradients — sells
  // the impasto / heavy-body read.
  WET_SHEEN: 0.75,
  // Snappier idle-freeze so the velocity field zeroes out faster after
  // the user lifts their finger; paint stops dead instead of drifting.
  IDLE_FREEZE_MS: 180,
  // Heavy palette-knife mountain texture: thickness-scaled noise on the
  // surface heightfield gives dense piles real peaks-and-valleys instead
  // of a smooth dome. 2.75 is the user-picked impasto level — strong
  // peaks-and-valleys without going fully chaotic. Thin edges stay clean
  // because amplitude scales with sqrt(T).
  HEIGHT_NOISE: 2.75,
};

export const PLAY_PRESET: Partial<FluidConfig> = {
  // Full coupling: paint rides the fluid field.
  PARTICLE_VELOCITY_GAIN: 0.15,
  // Full smear so the user's gestures feel "wet".
  KNIFE_SMEAR_GAIN: 1.0,
  // Default-ish decay; long swirls survive a beat.
  VELOCITY_DISSIPATION: 2.5,
};

/**
 * Tuning-only preset for the splat moment (tap-to-deposit). Seeded from
 * MIX_PRESET so behavior is identical until a tuning pass diverges the
 * splat-relevant knobs (SPLAT_*, PARTICLE_VELOCITY_GAIN, MASS_DECAY,
 * SPRITE_PX). Reached only via the dev-panel pill; real gameplay still
 * runs under `mix`.
 */
export const ADD_PRESET: Partial<FluidConfig> = {
  ...MIX_PRESET,
};

/** Resolve the effective config for a given phase. Pure. */
export function configForPhase(base: FluidConfig, phase: Phase): FluidConfig {
  const preset = phase === 'add' ? ADD_PRESET : phase === 'mix' ? MIX_PRESET : PLAY_PRESET;
  return { ...base, ...preset };
}
