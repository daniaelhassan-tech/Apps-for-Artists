/*
 * Stable-fluids simulator (Stam-style) coupled with a hybrid particle-pigment
 * pipeline. The velocity field is unchanged from the original engine; the
 * pigment layer is fully reworked:
 *
 *   - Pigment lives on GPU particles (see ./particles/ParticleSystem). Each
 *     particle carries a single pigment ID + mass. Particles sample the
 *     velocity field every frame and ride the same flow the dye used to.
 *   - Particles deposit additively into a PERSISTENT paint canvas as
 *     (K * thickness, thickness). Mass decays exponentially → per-particle
 *     deposit is bounded over its lifetime.
 *   - The persistent canvas is NEVER auto-cleared. Strokes survive ring-buffer
 *     wraps because the canvas already has their deposits. Explicit `clear()`
 *     wipes everything.
 *   - The display pass resolves the canvas via Beer-Lambert reflectance
 *     (`R = exp(-K * scale)`), thickness-driven opacity, and a sheen layer
 *     derived from the thickness gradient. Color is independent of thickness,
 *     so the same pigment reads as the same color regardless of how thick
 *     the deposit is.
 *   - Knife smear: when `splat(_, addDye=false)` is called, the engine flags
 *     the next `step()` to ALSO advect the persistent canvas by the velocity
 *     field — paint drags along the knife stroke and colors stir together.
 *     Brush strokes (addDye=true) leave the canvas untouched: paint stays
 *     exactly where it was deposited.
 *
 * Backward compat:
 *   - `splat({...color}, addDye)` still works. The engine looks up (or
 *     registers) the color in its PigmentRegistry on first use, then emits
 *     particles with that pigment ID.
 *   - For new code, prefer `registerPigment(rgb)` + `splatPigment(...)` to
 *     avoid the per-splat color-hash lookup.
 *
 * Velocity solver ported from PavelDoGreat/WebGL-Fluid-Simulation (MIT, 2017).
 */

import { configForPhase, PAINT_CONFIG, type FluidConfig, type Phase } from './config';
import { ParticleSystem } from './particles/ParticleSystem';
import { PigmentRegistry, type LinearRGB } from './particles/PigmentRegistry';
import {
  depositionDisplayShader,
  homogenizePaintShader,
  knifeMixShader,
  recipePullShader,
  saturatePaintShader,
} from './particles/particleShaders';
import {
  advectionShader,
  baseVertexShader,
  clearShader,
  curlShader,
  divergenceShader,
  gradientSubtractShader,
  pressureShader,
  splatShader,
  vorticityShader,
} from './shaders';
import type { DiagnosticReport, SplatInput, SplatPigmentInput } from './types';
import {
  compileShader,
  createDoubleFBO,
  createFBO,
  createProgram,
  getResolution,
  probeWebGLCaps,
  type DoubleFBO,
  type FBO,
  type GL,
  type ProgramHandle,
  type WebGLCaps,
} from './webgl';

// Re-export so existing call sites that imported types from this module still work.
export type { FluidConfig } from './config';
export { PAINT_CONFIG } from './config';
export type { DiagnosticReport, SplatInput as Splat } from './types';

/**
 * Per-pixel cap on the paint canvas's accumulated thickness (alpha channel).
 *
 * The deposit pass writes additively into an RGBA16F texture, whose half-float
 * range tops out at ~65504. The cap is purely defensive armor against NaN
 * blooms from overflow.
 *
 * 256 chosen because:
 *   - Color identity is preserved (the saturate pass scales dep.rgb in the
 *     same ratio as dep.a, so K_avg = dep.rgb/dep.a is unchanged).
 *   - With the deep-blue pigment's K_b ≈ 3.8, dep.rgb peaks near 256 × 3.8
 *     ≈ 1000 — well under the half-float ceiling.
 *   - The display shader uses sqrt(T) for the surface relief, so even at
 *     this much higher cap the lighting stays stable. The cap mainly exists
 *     to prevent runaway numerical pathology, not to bound visual feel.
 *   - Higher cap = more headroom for thickness variation = less "fixed
 *     height plateau" in the center of long-dwell paint piles.
 */
const SATURATE_MAX_ALPHA = 256.0;

export class FluidSimulation {
  private readonly gl: GL;
  private readonly caps: WebGLCaps;
  /**
   * Mutable config. Mutated in place (rather than reassigned) so existing
   * captured references — including `this.particles`'s closure — keep reading
   * the live values without re-plumbing. Use `updateConfig()` or `setPhase()`
   * to change knobs at runtime.
   */
  private readonly config: FluidConfig;
  /**
   * When false, brush/segment splat emission is suppressed (velocity is still
   * injected). Lets the mode keep gestures interactive after "fully mix"
   * without depositing fresh pigment on the homogenized canvas.
   */
  private pigmentEmissionEnabled = true;

  /** Persistent paint canvas: accumulates (K*T, T) from particles. Optional advection during knife strokes. */
  private paint!: DoubleFBO;
  private velocity!: DoubleFBO;
  private divergence!: FBO;
  private curl!: FBO;
  private pressure!: DoubleFBO;

  private blit: (target: FBO | null, clear?: boolean) => void;
  /** Engine-owned full-screen-quad VBO (created by createBlitter via attribute 0). */
  private quadVbo: WebGLBuffer | null = null;

  private clearProgram!: ProgramHandle;
  private splatProgram!: ProgramHandle; // velocity splat (additive)
  private advectionProgram!: ProgramHandle;
  private divergenceProgram!: ProgramHandle;
  private curlProgram!: ProgramHandle;
  private vorticityProgram!: ProgramHandle;
  private pressureProgram!: ProgramHandle;
  private gradientSubtractProgram!: ProgramHandle;
  /** Beer-Lambert resolve of the paint canvas. */
  private displayProgram!: ProgramHandle;
  /** Homogenize: snap every painted pixel's K to a target K. */
  private homogenizeProgram!: ProgramHandle;
  /** Saturate: cap dep.a at a safe ceiling, preserving K_avg = dep.rgb/dep.a. */
  private saturateProgram!: ProgramHandle;
  /** Recipe pull: nudge painted pixels' K toward an analytical truth K. */
  private recipePullProgram!: ProgramHandle;
  /** Knife-mix: per-pixel local subtractive blend with streak variance. */
  private knifeMixProgram!: ProgramHandle;
  /**
   * Externally-set analytical truth K for the current recipe, or null when
   * no recipe is active. Driven by the mode via `setRecipeTargetK()`. The
   * pull pass only runs when this is non-null AND the recent splat was a
   * knife stroke AND config.RECIPE_PULL > 0.
   */
  private recipeTargetK: readonly [number, number, number] | null = null;

  private registry = new PigmentRegistry();
  private particles!: ParticleSystem;

  /** Color hash → pigmentId memo so the back-compat color form is O(1) after first use. */
  private readonly colorToId = new Map<string, number>();

  private aspectRatio = 1;

  private readonly initialFailureReason: string | null = null;

  /**
   * Set whenever the caller does `splat(_, addDye=false)` (knife mode). The
   * next `step()` advects the persistent paint canvas by the velocity field
   * one extra time, then resets this flag. Brush strokes (addDye=true) leave
   * it false, so paint stays put and the "pushing erases" failure mode of
   * the old dye-engine pipeline doesn't bite brush users.
   */
  private knifeSmearPending = false;

  constructor(gl: GL, config: FluidConfig = PAINT_CONFIG) {
    this.gl = gl;
    // Defensive copy: caller's config object isn't aliased, and our in-place
    // updates (updateConfig / setPhase) don't bleed back to the caller.
    this.config = { ...config };
    this.caps = probeWebGLCaps(gl);

    if (this.caps.formatRGBA == null) {
      this.initialFailureReason =
        'This device cannot render the fluid simulation: half-float color buffer support is missing. ' +
        `(WebGL${this.caps.isWebGL2 ? '2' : '1'} detected.)`;
      this.blit = () => {};
      return;
    }

    this.aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
    // createBlitter sets up the engine's quad VBO at attribute 0 and returns
    // both the blit fn and the buffer (we expose the buffer so the particle
    // deposit pass can re-bind it after swapping the slot VBO in/out).
    const { blit, quadVbo } = createBlitterWithBuffer(gl);
    this.blit = blit;
    this.quadVbo = quadVbo;

    this.initShaders();
    this.initFramebuffers();
    this.particles = new ParticleSystem(gl, this.caps, config, this.registry);
  }

  failureReason(): string | null {
    return this.initialFailureReason;
  }

  diagnostics(): DiagnosticReport {
    return {
      isWebGL2: this.caps.isWebGL2,
      formatRGBA: this.formatRGBAName(),
      supportLinearFiltering: this.caps.supportLinearFiltering,
      simWidth: this.velocity?.width ?? 0,
      simHeight: this.velocity?.height ?? 0,
      dyeWidth: this.paint?.width ?? 0,
      dyeHeight: this.paint?.height ?? 0,
      particleCount: this.config.MAX_PARTICLES,
      approxLiveParticles: Math.round(this.particles?.approxLiveCount() ?? 0),
      pigmentsRegistered: this.registry.count(),
    };
  }

  private formatRGBAName(): string {
    const f = this.caps.formatRGBA;
    if (f == null) return 'unsupported';
    if (this.caps.isWebGL2) return 'WebGL2 RGBA16F';
    return 'WebGL1 RGBA + HALF_FLOAT_OES';
  }

  private initShaders(): void {
    const gl = this.gl;
    const vs = compileShader(gl, gl.VERTEX_SHADER, baseVertexShader);
    const manualFilter = this.caps.supportLinearFiltering ? null : ['MANUAL_FILTERING'];

    const fsClear = compileShader(gl, gl.FRAGMENT_SHADER, clearShader);
    const fsSplat = compileShader(gl, gl.FRAGMENT_SHADER, splatShader);
    const fsAdvect = compileShader(gl, gl.FRAGMENT_SHADER, advectionShader, manualFilter);
    const fsDiv = compileShader(gl, gl.FRAGMENT_SHADER, divergenceShader);
    const fsCurl = compileShader(gl, gl.FRAGMENT_SHADER, curlShader);
    const fsVort = compileShader(gl, gl.FRAGMENT_SHADER, vorticityShader);
    const fsPress = compileShader(gl, gl.FRAGMENT_SHADER, pressureShader);
    const fsGrad = compileShader(gl, gl.FRAGMENT_SHADER, gradientSubtractShader);
    const fsDisplay = compileShader(gl, gl.FRAGMENT_SHADER, depositionDisplayShader);
    const fsHomogenize = compileShader(gl, gl.FRAGMENT_SHADER, homogenizePaintShader);
    const fsSaturate = compileShader(gl, gl.FRAGMENT_SHADER, saturatePaintShader);
    const fsRecipePull = compileShader(gl, gl.FRAGMENT_SHADER, recipePullShader);
    const fsKnifeMix = compileShader(gl, gl.FRAGMENT_SHADER, knifeMixShader);

    this.clearProgram = createProgram(gl, vs, fsClear);
    this.splatProgram = createProgram(gl, vs, fsSplat);
    this.advectionProgram = createProgram(gl, vs, fsAdvect);
    this.divergenceProgram = createProgram(gl, vs, fsDiv);
    this.curlProgram = createProgram(gl, vs, fsCurl);
    this.vorticityProgram = createProgram(gl, vs, fsVort);
    this.pressureProgram = createProgram(gl, vs, fsPress);
    this.gradientSubtractProgram = createProgram(gl, vs, fsGrad);
    this.displayProgram = createProgram(gl, vs, fsDisplay);
    this.homogenizeProgram = createProgram(gl, vs, fsHomogenize);
    this.saturateProgram = createProgram(gl, vs, fsSaturate);
    this.recipePullProgram = createProgram(gl, vs, fsRecipePull);
    this.knifeMixProgram = createProgram(gl, vs, fsKnifeMix);
  }

  private initFramebuffers(): void {
    const gl = this.gl;
    const caps = this.caps;
    if (caps.formatRGBA == null) return;

    const simRes = getResolution(gl, this.config.SIM_RESOLUTION);
    const paintRes = getResolution(gl, this.config.DYE_RESOLUTION);
    const texType = caps.halfFloatTexType;
    const rgba = caps.formatRGBA;
    const rg = caps.formatRG ?? rgba;
    const r = caps.formatR ?? rgba;
    const filtering = caps.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    gl.disable(gl.BLEND);

    // Persistent paint canvas — same DoubleFBO pattern as the old dye field,
    // but it stores (K*thickness, thickness) accumulated additively over time
    // rather than (color, alpha) replaced/mixed per splat. The double buffer
    // is used when knife smear advects the canvas (read→write, swap); during
    // brush strokes, only the read side is touched (additive accumulation).
    this.paint = createDoubleFBO(
      gl,
      paintRes.width,
      paintRes.height,
      rgba.internalFormat,
      rgba.format,
      texType,
      filtering,
    );
    this.velocity = createDoubleFBO(
      gl,
      simRes.width,
      simRes.height,
      rg.internalFormat,
      rg.format,
      texType,
      filtering,
    );
    this.divergence = createFBO(
      gl,
      simRes.width,
      simRes.height,
      r.internalFormat,
      r.format,
      texType,
      gl.NEAREST,
    );
    this.curl = createFBO(
      gl,
      simRes.width,
      simRes.height,
      r.internalFormat,
      r.format,
      texType,
      gl.NEAREST,
    );
    this.pressure = createDoubleFBO(
      gl,
      simRes.width,
      simRes.height,
      r.internalFormat,
      r.format,
      texType,
      gl.NEAREST,
    );
  }

  // ---- Public API -------------------------------------------------------

  /**
   * Register a pigment by its linear-RGB color. Returns a stable integer ID
   * used by splatPigment / splatPigmentSegment. Idempotent on color (same
   * RGB triple to 4 decimal places returns the same ID).
   */
  registerPigment(rgb: LinearRGB): number {
    const id = this.registry.register(rgb);
    this.particles?.markLUTDirty();
    return id;
  }

  /**
   * Apply a velocity splat at (x, y) and optionally emit pigment particles.
   * Back-compat with the pre-particle API; new code should prefer
   * `splatPigment` to skip the per-splat color-hash lookup.
   *
   * @param addDye  When false, knife mode: velocity-only splat, then the next
   *                `step()` advects the persistent paint canvas (smear).
   */
  splat(s: SplatInput, addDye: boolean = true): void {
    if (this.initialFailureReason != null) return;
    this.injectVelocity(s, /*isKnife*/ !addDye);
    if (!addDye || !this.pigmentEmissionEnabled) {
      this.knifeSmearPending = true;
      return;
    }
    const pigmentId = this.resolvePigmentForColor(s.color);
    this.emitParticlesAt(s, pigmentId, /*isKnife*/ false);
  }

  /**
   * Direct pigment-ID splat. Caller has already registered the pigment via
   * `registerPigment()`. Faster than `splat({color})` for hot paths.
   *
   * @param addDye  When false, knife mode (no emission, canvas advects).
   */
  splatPigment(s: SplatPigmentInput, addDye: boolean = true): void {
    if (this.initialFailureReason != null) return;
    const synthetic: SplatInput = {
      x: s.x,
      y: s.y,
      dx: s.dx,
      dy: s.dy,
      // Velocity splat shader doesn't read this — only dx/dy via the `color` uniform.
      color: { r: 0, g: 0, b: 0 },
    };
    this.injectVelocity(synthetic, /*isKnife*/ !addDye);
    if (!addDye || !this.pigmentEmissionEnabled) {
      // In play phase (emission off), brush gestures behave like knife: paint
      // advects with velocity instead of having fresh pigment deposited.
      this.knifeSmearPending = true;
      return;
    }
    const count = s.count ?? this.config.PARTICLES_PER_SPLAT;
    this.emitParticlesAt(synthetic, s.pigmentId, /*isKnife*/ false, count);
  }

  /**
   * Merge a partial config into the live config. Mutates `this.config` in
   * place so existing captured references (notably `this.particles`) see the
   * new values on the next frame. Use this from the React layer when the
   * `config` prop changes, or from a dev panel for live tweaking.
   */
  updateConfig(partial: Partial<FluidConfig>): void {
    Object.assign(this.config, partial);
  }

  /**
   * Switch fluid-sim behavior between `mix` (realistic stacking, damped
   * velocity coupling) and `play` (full fluid drama on an already-mixed
   * canvas). Implemented as a config merge — see `configForPhase()`.
   */
  setPhase(phase: Phase): void {
    const next = configForPhase(this.config, phase);
    Object.assign(this.config, next);
  }

  /**
   * Toggle whether ANY new pigment K is added to the canvas. Two effects when
   * `enabled = false`:
   *   1. New brush/segment splats inject velocity only — no fresh particles
   *      are emitted (existing behavior).
   *   2. Already-alive particles stop depositing into the persistent paint
   *      canvas. Their state textures still advect/decay, but they no longer
   *      add K. This prevents the "flash back to prior color" effect during
   *      knife strokes that follow brushwork — without it, particles from
   *      recent brushwork keep re-dumping their original pigment K into the
   *      canvas every frame and fight the smear.
   *
   * Velocity is still injected on splats when emission is off, so gestures
   * keep moving paint. The mode should call `setPigmentEmission(false)` when
   * the user switches to a knife/mixing tool, and back to `true` when they
   * pick up a brush.
   */
  setPigmentEmission(enabled: boolean): void {
    this.pigmentEmissionEnabled = enabled;
  }

  /**
   * Set the analytical truth-K for the current recipe so the engine can
   * continuously pull painted pixels toward it during knife mixing (see
   * `RECIPE_PULL` in config + the recipe-pull pass in `step()`). Pass `null`
   * to disable the pull (e.g., when no dollops are placed yet).
   */
  setRecipeTargetK(targetK: readonly [number, number, number] | null): void {
    this.recipeTargetK = targetK;
  }

  /**
   * Snap every painted pixel of the persistent paint canvas to a uniform
   * absorption coefficient `targetK`. Thickness (alpha) is preserved, so
   * the deposit looks the same shape and density — only the resolved color
   * changes. Used after "fully mix" so the visible canvas matches the
   * analytical mixer truth.
   */
  homogenize(targetK: readonly [number, number, number]): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    gl.disable(gl.BLEND);
    this.homogenizeProgram.bind();
    gl.uniform1i(this.homogenizeProgram.uniforms.uSource, this.paint.read.attach(0));
    gl.uniform3f(this.homogenizeProgram.uniforms.uTargetK, targetK[0], targetK[1], targetK[2]);
    this.blit(this.paint.write);
    this.paint.swap();
  }

  /** Wipe the velocity field to zero. Call on pointer-up so paint stops dead. */
  clearVelocity(): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    this.clearProgram.bind();
    gl.uniform1f(this.clearProgram.uniforms.value, 0);
    gl.uniform1i(this.clearProgram.uniforms.uTexture, this.velocity.read.attach(0));
    this.blit(this.velocity.write);
    this.velocity.swap();
  }

  /** Wipe paint canvas + particle mass + velocity. Equivalent to a fresh canvas. */
  clear(): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;

    // Paint canvas: clear both sides of the DoubleFBO so a subsequent
    // knife-smear advection doesn't sample stale data through swap.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.paint.read.fbo);
    gl.viewport(0, 0, this.paint.read.width, this.paint.read.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.paint.write.fbo);
    gl.clear(gl.COLOR_BUFFER_BIT);

    this.particles.clear();
    this.clearVelocity();
  }

  /**
   * Line-segment splat — N sub-samples between (prevX,prevY) and (x,y) so a
   * fast drag doesn't pearl. Velocity is injected at each sub-sample; pigment
   * particles emit only when `addDye=true` (brush mode).
   */
  splatSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    color: { r: number; g: number; b: number },
    addDye: boolean = true,
  ): void {
    const pigmentId = addDye ? this.resolvePigmentForColor(color) : -1;
    this.splatSegmentInternal(prevX, prevY, x, y, color, pigmentId, addDye);
  }

  /** Pigment-ID segment splat. Pair with `splatPigment` for hot paths. */
  splatPigmentSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    pigmentId: number,
    addDye: boolean = true,
  ): void {
    this.splatSegmentInternal(prevX, prevY, x, y, { r: 0, g: 0, b: 0 }, pigmentId, addDye);
  }

  // ---- Frame loop -------------------------------------------------------

  /**
   * Advance the simulation by `dt` seconds.
   *
   * Pipeline:
   *   1-7. Stam stable-fluids velocity solver (unchanged from the original).
   *   8.   Flush particle emission queue (CPU→GPU writes via texSubImage2D).
   *   9.   Advect particle state textures (positions, mass decay).
   *   10.  Deposit live particles into the persistent paint canvas (additive).
   *   11.  IF knifeSmearPending: advect the paint canvas by velocity (smear).
   *        Then clear the flag.
   */
  step(dt: number): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    const { velocity, divergence, curl, pressure, config } = this;

    gl.disable(gl.BLEND);

    // 1. Curl
    this.curlProgram.bind();
    gl.uniform2f(this.curlProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(this.curlProgram.uniforms.uVelocity, velocity.read.attach(0));
    this.blit(curl);

    // 2. Vorticity
    this.vorticityProgram.bind();
    gl.uniform2f(
      this.vorticityProgram.uniforms.texelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );
    gl.uniform1i(this.vorticityProgram.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(this.vorticityProgram.uniforms.uCurl, curl.attach(1));
    gl.uniform1f(this.vorticityProgram.uniforms.curl, config.CURL);
    gl.uniform1f(this.vorticityProgram.uniforms.dt, dt);
    this.blit(velocity.write);
    velocity.swap();

    // 3. Divergence
    this.divergenceProgram.bind();
    gl.uniform2f(
      this.divergenceProgram.uniforms.texelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );
    gl.uniform1i(this.divergenceProgram.uniforms.uVelocity, velocity.read.attach(0));
    this.blit(divergence);

    // 4. Clear pressure (partial decay).
    this.clearProgram.bind();
    gl.uniform1i(this.clearProgram.uniforms.uTexture, pressure.read.attach(0));
    gl.uniform1f(this.clearProgram.uniforms.value, config.PRESSURE);
    this.blit(pressure.write);
    pressure.swap();

    // 5. Pressure (Jacobi iterations)
    this.pressureProgram.bind();
    gl.uniform2f(this.pressureProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(this.pressureProgram.uniforms.uDivergence, divergence.attach(0));
    for (let i = 0; i < config.PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(this.pressureProgram.uniforms.uPressure, pressure.read.attach(1));
      this.blit(pressure.write);
      pressure.swap();
    }

    // 6. Gradient subtract
    this.gradientSubtractProgram.bind();
    gl.uniform2f(
      this.gradientSubtractProgram.uniforms.texelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );
    gl.uniform1i(this.gradientSubtractProgram.uniforms.uPressure, pressure.read.attach(0));
    gl.uniform1i(this.gradientSubtractProgram.uniforms.uVelocity, velocity.read.attach(1));
    this.blit(velocity.write);
    velocity.swap();

    // 7. Velocity self-advection
    this.advectionProgram.bind();
    gl.uniform2f(
      this.advectionProgram.uniforms.texelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );
    gl.uniform2f(
      this.advectionProgram.uniforms.dyeTexelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );
    const velocityId = velocity.read.attach(0);
    gl.uniform1i(this.advectionProgram.uniforms.uVelocity, velocityId);
    gl.uniform1i(this.advectionProgram.uniforms.uSource, velocityId);
    gl.uniform1f(this.advectionProgram.uniforms.dt, dt);
    gl.uniform1f(this.advectionProgram.uniforms.dissipation, config.VELOCITY_DISSIPATION);
    gl.uniform1f(this.advectionProgram.uniforms.uShearThin, config.SHEAR_THIN);
    gl.uniform1f(this.advectionProgram.uniforms.uStickyAlpha, 0.0);
    // Velocity self-advection: velocity texture has no meaningful alpha →
    // thickness drag is a no-op here. Pass 0 explicitly so the uniform is set.
    gl.uniform1f(this.advectionProgram.uniforms.uThicknessDrag, 0.0);
    // Velocity decays from drag (correct: damps velocity magnitude).
    gl.uniform1f(this.advectionProgram.uniforms.uDragAttenuatesDt, 0.0);
    this.blit(velocity.write);
    velocity.swap();

    // 8. Flush particle emission queue (CPU→GPU writes).
    this.particles.flushEmissionQueue();

    // 9. Advect particle state.
    this.particles.advect(velocity.read, velocity.texelSizeX, velocity.texelSizeY, dt, this.blit);

    // 10. Deposit live particles into the persistent paint canvas (additive).
    // When pigment emission is off (e.g., the mode has switched to the knife
    // tool), suspend deposit too — otherwise particles emitted by earlier
    // brushwork keep dumping pure-pigment K into the canvas every frame at
    // their current positions, fighting the knife smear and producing a
    // visible "flash back to prior color" along the knife's trail.
    if (this.quadVbo == null) throw new Error('quadVbo not initialized');
    if (this.pigmentEmissionEnabled) {
      this.particles.deposit(this.paint.read, this.quadVbo);
    }

    // 10b. Saturate cap. With MASS_DECAY=0 each particle keeps depositing
    // every frame for its ring-buffer lifetime, which causes dep.a (and
    // dep.rgb) to overflow half-float at long-dwell pixels. The overflow
    // resolves as NaN/Inf in the display shader → cream/white bloom. This
    // pass caps dep.a at SATURATE_MAX_ALPHA, scaling dep.rgb proportionally
    // so K_avg = dep.rgb/dep.a (the color identity) is preserved. Once a
    // pixel is past the cap, additional paint adds no visual signal anyway
    // (Beer-Lambert resolve is fully opaque).
    this.saturateProgram.bind();
    gl.uniform1i(this.saturateProgram.uniforms.uSource, this.paint.read.attach(0));
    gl.uniform1f(this.saturateProgram.uniforms.uMaxAlpha, SATURATE_MAX_ALPHA);
    this.blit(this.paint.write);
    this.paint.swap();

    // 11. Knife smear: advect the paint canvas by velocity ONE extra time when
    // the most recent splat was knife (addDye=false). Brush strokes skip this
    // → paint stays where deposited (no "pushing erases" for brush users).
    if (this.knifeSmearPending && this.config.KNIFE_SMEAR_GAIN > 0) {
      this.advectionProgram.bind();
      gl.uniform2f(
        this.advectionProgram.uniforms.texelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
      gl.uniform2f(
        this.advectionProgram.uniforms.dyeTexelSize,
        this.paint.texelSizeX,
        this.paint.texelSizeY,
      );
      gl.uniform1i(this.advectionProgram.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(this.advectionProgram.uniforms.uSource, this.paint.read.attach(1));
      gl.uniform1f(this.advectionProgram.uniforms.dt, dt * this.config.KNIFE_SMEAR_GAIN);
      gl.uniform1f(this.advectionProgram.uniforms.dissipation, 0.0);
      // Knife smear on the paint canvas: drag reduces effective dt so paint
      // moves LESS in thick / slow regions but isn't erased — conservation of
      // mass under knife motion.
      gl.uniform1f(this.advectionProgram.uniforms.uShearThin, this.config.SHEAR_THIN);
      // Sticky alpha is REQUIRED for the paint canvas (advection shader's own
      // contract — shaders.ts:259). With sticky=0 the trailing edge of the
      // knife back-traces onto bare canvas and the destination's alpha gets
      // backfilled with 0, so paint vanishes behind the blade and the
      // canvas-bare or under-layer shows through. Sticky=1 takes alpha =
      // max(current, advected) and blends RGB by alpha contribution, so the
      // knife drags paint mass with it instead of displacing it into bare.
      gl.uniform1f(this.advectionProgram.uniforms.uStickyAlpha, 1.0);
      gl.uniform1f(this.advectionProgram.uniforms.uThicknessDrag, this.config.THICKNESS_DRAG);
      gl.uniform1f(this.advectionProgram.uniforms.uDragAttenuatesDt, 1.0);
      this.blit(this.paint.write);
      this.paint.swap();

      // 11b. Knife-mix: per-pixel local subtractive blend under the moving
      // knife. Samples an 8-tap disc around each pixel, takes the mass-
      // weighted K-average (chemically correct subtractive mix), and lerps
      // the pixel toward that average — gated by velocity (so only paint
      // currently under the knife mixes) and modulated by per-pixel noise
      // (so the mix emerges as streaks). Runs BEFORE recipe-pull so that
      // pull then drifts the locally-mixed result toward analytical truth.
      if (this.config.KNIFE_MIX_RATE > 0) {
        this.knifeMixProgram.bind();
        gl.uniform1i(this.knifeMixProgram.uniforms.uSource, this.paint.read.attach(0));
        gl.uniform1i(this.knifeMixProgram.uniforms.uVelocity, velocity.read.attach(1));
        gl.uniform1f(this.knifeMixProgram.uniforms.uRate, this.config.KNIFE_MIX_RATE);
        gl.uniform1f(this.knifeMixProgram.uniforms.uStreak, this.config.KNIFE_MIX_STREAK);
        // Edge length in UV units. Drives the perpendicular-to-motion sample
        // line in knifeMixShader (kernel is anisotropic, not isotropic).
        gl.uniform1f(this.knifeMixProgram.uniforms.uLength, this.config.KNIFE_MIX_LENGTH);
        this.blit(this.paint.write);
        this.paint.swap();
      }

      // 11c. Recipe-pull: during active knife mixing, lerp each painted
      // pixel's K_avg toward the analytical truth K — but only at pixels
      // where the velocity field is currently pushing (i.e., directly under
      // the moving knife). Pixels outside the touch zone are left alone so
      // mixing is local to the blade, not a global tint. Brush strokes
      // never trigger this branch, so adding paint stays a pure-pigment
      // deposit that never lies.
      if (this.recipeTargetK != null && this.config.RECIPE_PULL > 0) {
        this.recipePullProgram.bind();
        gl.uniform1i(this.recipePullProgram.uniforms.uSource, this.paint.read.attach(0));
        gl.uniform1i(this.recipePullProgram.uniforms.uVelocity, velocity.read.attach(1));
        gl.uniform3f(
          this.recipePullProgram.uniforms.uTargetK,
          this.recipeTargetK[0],
          this.recipeTargetK[1],
          this.recipeTargetK[2],
        );
        gl.uniform1f(this.recipePullProgram.uniforms.uPullStrength, this.config.RECIPE_PULL);
        this.blit(this.paint.write);
        this.paint.swap();
      }
    }
    this.knifeSmearPending = false;
  }

  /**
   * Render the paint canvas to the default framebuffer via Beer-Lambert resolve.
   * Color is thickness-independent: same pigment reads the same color
   * regardless of how thick the deposit is. Thickness drives opacity.
   */
  render(): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    gl.disable(gl.BLEND);
    this.displayProgram.bind();
    gl.uniform2f(
      this.displayProgram.uniforms.texelSize,
      this.paint.texelSizeX,
      this.paint.texelSizeY,
    );
    gl.uniform1f(this.displayProgram.uniforms.uShading, this.config.SHADING_STRENGTH);
    gl.uniform1f(this.displayProgram.uniforms.uSheen, this.config.WET_SHEEN);
    gl.uniform1f(this.displayProgram.uniforms.uAbsorbScale, this.config.ABSORB_SCALE);
    gl.uniform1f(this.displayProgram.uniforms.uOpacityK, this.config.OPACITY_K);
    gl.uniform1f(this.displayProgram.uniforms.uHeightNoise, this.config.HEIGHT_NOISE);
    gl.uniform1i(this.displayProgram.uniforms.uTexture, this.paint.read.attach(0));
    this.blit(null);
  }

  // ---- Internals --------------------------------------------------------

  /** Velocity injection at (s.x, s.y). Pure shader pass; doesn't touch paint. */
  private injectVelocity(s: SplatInput, isKnife: boolean): void {
    const gl = this.gl;
    const fx = s.x;
    const fy = 1.0 - s.y; // flip Y to GL convention
    const dx = s.dx * this.config.SPLAT_FORCE;
    const dy = -s.dy * this.config.SPLAT_FORCE;

    const segLen = Math.hypot(s.dx, s.dy);
    const dirX = segLen > 1e-6 ? s.dx / segLen : 0;
    const dirY = segLen > 1e-6 ? -s.dy / segLen : 0;

    this.splatProgram.bind();
    gl.uniform1i(this.splatProgram.uniforms.uTarget, this.velocity.read.attach(0));
    // splatShader gates knife-mode velocity injection by the dye/paint alpha
    // (knife can only push existing paint). Bind the paint canvas's alpha
    // channel for that check — for brush mode (uKnifeMode=0) the gate is 1
    // regardless, so this binding is a no-op semantically.
    gl.uniform1i(this.splatProgram.uniforms.uDye, this.paint.read.attach(1));
    gl.uniform1f(this.splatProgram.uniforms.aspectRatio, this.aspectRatio);
    gl.uniform2f(this.splatProgram.uniforms.point, fx, fy);
    gl.uniform3f(this.splatProgram.uniforms.color, dx, dy, 0.0);
    gl.uniform1f(
      this.splatProgram.uniforms.radius,
      correctRadius(this.config.SPLAT_RADIUS / 100.0, this.aspectRatio),
    );
    gl.uniform1f(this.splatProgram.uniforms.uYieldStress, this.config.YIELD_STRESS);
    gl.uniform1f(this.splatProgram.uniforms.uKnifeMode, isKnife ? 1.0 : 0.0);
    gl.uniform2f(this.splatProgram.uniforms.uStrokeDir, dirX, dirY);
    this.blit(this.velocity.write);
    this.velocity.swap();
  }

  /** Emit a disk of particles at the splat point with stroke-aware shape. */
  private emitParticlesAt(
    s: SplatInput,
    pigmentId: number,
    isKnife: boolean,
    count: number = this.config.PARTICLES_PER_SPLAT,
  ): void {
    const segLen = Math.hypot(s.dx, s.dy);
    const dirX = segLen > 1e-6 ? s.dx / segLen : 0;
    const dirY = segLen > 1e-6 ? s.dy / segLen : 0;
    this.particles.emitDisk(s.x, s.y, pigmentId, count, dirX, dirY, isKnife, this.aspectRatio);
  }

  private splatSegmentInternal(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    velocityColor: { r: number; g: number; b: number },
    pigmentId: number,
    addDye: boolean,
  ): void {
    const dx = x - prevX;
    const dy = y - prevY;
    const dist = Math.hypot(dx, dy);
    // Splat density: roughly one splat per 0.5% of screen distance.
    // Hard cap to keep frame budget bounded on giant gestures.
    const count = Math.min(32, Math.max(1, Math.ceil(dist / 0.005)));
    const countPerSub = this.config.SEGMENT_PARTICLES_PER_SUBSAMPLE;
    const emit = addDye && this.pigmentEmissionEnabled;
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / count;
      const sx = prevX + dx * t;
      const sy = prevY + dy * t;
      const sub: SplatInput = { x: sx, y: sy, dx, dy, color: velocityColor };
      this.injectVelocity(sub, /*isKnife*/ !addDye);
      if (emit) {
        this.emitParticlesAt(sub, pigmentId, /*isKnife*/ false, countPerSub);
      }
    }
    if (!emit) this.knifeSmearPending = true;
  }

  private resolvePigmentForColor(color: { r: number; g: number; b: number }): number {
    const key = `${color.r.toFixed(4)},${color.g.toFixed(4)},${color.b.toFixed(4)}`;
    const cached = this.colorToId.get(key);
    if (cached != null) return cached;
    const id = this.registry.register(color);
    this.particles?.markLUTDirty();
    this.colorToId.set(key, id);
    return id;
  }
}

/**
 * Variant of `createBlitter` from webgl.ts that also returns the quad VBO it
 * created, so the particle deposit pass can re-bind it to attribute 0 after
 * temporarily swapping in the per-particle slot VBO.
 *
 * Implementation mirrors createBlitter; the only difference is exposing the
 * vbo handle. Kept here (rather than refactoring webgl.ts) to keep this
 * change additive and localized.
 */
function createBlitterWithBuffer(gl: GL): {
  blit: (target: FBO | null, clear?: boolean) => void;
  quadVbo: WebGLBuffer;
} {
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  if (vbo == null || ibo == null) throw new Error('createBuffer returned null');
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const blit = (target: FBO | null, clear = false): void => {
    if (target == null) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else {
      gl.viewport(0, 0, target.width, target.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    }
    if (clear) {
      gl.clearColor(0.0, 0.0, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };

  return { blit, quadVbo: vbo };
}

function correctRadius(radius: number, aspectRatio: number): number {
  return aspectRatio > 1 ? radius * aspectRatio : radius;
}
