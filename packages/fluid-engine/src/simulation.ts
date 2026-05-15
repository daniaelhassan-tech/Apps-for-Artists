/*
 * Stable-fluids simulator (Stam-style: curl → vorticity → divergence →
 * pressure projection → gradient subtract → advection of velocity) coupled
 * with a GPU particle pigment system for color.
 *
 * Knobs that matter for paint feel:
 *   - VELOCITY_DISSIPATION  high  → paint decelerates fast (sticky)
 *   - CURL                  low   → no spontaneous swirling (paint is not smoke)
 *   - PRESSURE_ITERATIONS   ~20   → incompressibility, gives the smear feel
 *   - MASS_DECAY            controls how quickly pigment fades after a stroke
 *
 * Pigment architecture (Stage 1 of the particle refactor):
 *   - The velocity field stays Eulerian; same Stam solver as before.
 *   - Pigment lives on GPU particles (see ./particles/ParticleSystem).
 *   - Particles sample the velocity field each frame and ride the flow.
 *   - Each frame, particles deposit (mass × absorption, mass × thickness)
 *     into a deposition FBO via additive blending.
 *   - The display pass resolves the deposition buffer via Beer-Lambert
 *     reflectance + thickness-based opacity.
 *
 * See README.md for the full rationale.
 *
 * Velocity solver ported from PavelDoGreat/WebGL-Fluid-Simulation (MIT, 2017).
 */

import { PAINT_CONFIG, type FluidConfig } from './config';
import { ParticleSystem } from './particles/ParticleSystem';
import { PigmentRegistry, type LinearRGB } from './particles/PigmentRegistry';
import { depositionDisplayShader } from './particles/particleShaders';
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
  createBlitter,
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

// Re-export so existing call sites still work during the transition.
export type { FluidConfig } from './config';
export { PAINT_CONFIG } from './config';
export type { DiagnosticReport, SplatInput as Splat } from './types';

export class FluidSimulation {
  private readonly gl: GL;
  private readonly caps: WebGLCaps;
  private readonly config: FluidConfig;

  private velocity!: DoubleFBO;
  private divergence!: FBO;
  private curl!: FBO;
  private pressure!: DoubleFBO;
  /** Deposition buffer particles draw into each frame; resolved by display pass. */
  private deposition!: FBO;

  private blit: (target: FBO | null, clear?: boolean) => void;

  private clearProgram!: ProgramHandle;
  private splatProgram!: ProgramHandle; // velocity splat (additive)
  private advectionProgram!: ProgramHandle;
  private divergenceProgram!: ProgramHandle;
  private curlProgram!: ProgramHandle;
  private vorticityProgram!: ProgramHandle;
  private pressureProgram!: ProgramHandle;
  private gradientSubtractProgram!: ProgramHandle;
  /** Reads deposition FBO, resolves Beer-Lambert + sheen, encodes sRGB to screen. */
  private displayProgram!: ProgramHandle;

  private registry = new PigmentRegistry();
  private particles!: ParticleSystem;

  /** Color → pigmentId memo for back-compat with the old color-based `splat()`. */
  private readonly colorToId = new Map<string, number>();

  // Aspect ratio of the on-screen drawing buffer. Used by velocity splat shader.
  private aspectRatio = 1;

  private readonly initialFailureReason: string | null = null;

  constructor(gl: GL, config: FluidConfig = PAINT_CONFIG) {
    this.gl = gl;
    this.config = config;
    this.caps = probeWebGLCaps(gl);

    if (this.caps.formatRGBA == null) {
      this.initialFailureReason =
        'This device cannot render the fluid simulation: half-float color buffer support is missing. ' +
        `(WebGL${this.caps.isWebGL2 ? '2' : '1'} detected.)`;
      this.blit = () => {};
      return;
    }

    this.aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
    this.blit = createBlitter(gl);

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
      depositionWidth: this.deposition?.width ?? 0,
      depositionHeight: this.deposition?.height ?? 0,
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

    this.clearProgram = createProgram(gl, vs, fsClear);
    this.splatProgram = createProgram(gl, vs, fsSplat);
    this.advectionProgram = createProgram(gl, vs, fsAdvect);
    this.divergenceProgram = createProgram(gl, vs, fsDiv);
    this.curlProgram = createProgram(gl, vs, fsCurl);
    this.vorticityProgram = createProgram(gl, vs, fsVort);
    this.pressureProgram = createProgram(gl, vs, fsPress);
    this.gradientSubtractProgram = createProgram(gl, vs, fsGrad);
    this.displayProgram = createProgram(gl, vs, fsDisplay);
  }

  private initFramebuffers(): void {
    const gl = this.gl;
    const caps = this.caps;
    if (caps.formatRGBA == null) return;

    const simRes = getResolution(gl, this.config.SIM_RESOLUTION);
    const depositionRes = getResolution(gl, this.config.DYE_RESOLUTION);
    const texType = caps.halfFloatTexType;
    const rgba = caps.formatRGBA;
    const rg = caps.formatRG ?? rgba;
    const r = caps.formatR ?? rgba;
    const filtering = caps.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    gl.disable(gl.BLEND);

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
    this.deposition = createFBO(
      gl,
      depositionRes.width,
      depositionRes.height,
      rgba.internalFormat,
      rgba.format,
      texType,
      filtering,
    );
  }

  // ---- Public API -------------------------------------------------------

  /**
   * Register a pigment by its linear-RGB color. Returns a stable integer ID
   * used by splatPigment / splatPigmentSegment. Idempotent on color.
   */
  registerPigment(rgb: LinearRGB): number {
    return this.registry.register(rgb);
  }

  /**
   * Apply a velocity splat at (x, y) and optionally emit particles for the
   * given color. Back-compat with the pre-particle API; new code should use
   * `splatPigment` to avoid the per-splat color-registration lookup.
   */
  splat(s: SplatInput, addDye: boolean = true): void {
    if (this.initialFailureReason != null) return;
    this.injectVelocity(s);
    if (!addDye) return;
    const pigmentId = this.resolvePigmentForColor(s.color);
    this.emitParticles(s.x, s.y, pigmentId, this.config.PARTICLES_PER_SPLAT);
  }

  /**
   * Direct pigment splat — caller has already registered the pigment and
   * holds its ID. Avoids the back-compat color-hash lookup.
   */
  splatPigment(s: SplatPigmentInput, addDye: boolean = true): void {
    if (this.initialFailureReason != null) return;
    this.injectVelocity({
      x: s.x,
      y: s.y,
      dx: s.dx,
      dy: s.dy,
      // Velocity splat doesn't use the color uniform's RGB channels — only its
      // x/y components, which the shader maps from dx/dy. Pass zero RGB.
      color: { r: 0, g: 0, b: 0 },
    });
    if (!addDye) return;
    this.emitParticles(s.x, s.y, s.pigmentId, s.count ?? this.config.PARTICLES_PER_SPLAT);
  }

  /** Wipe the velocity field to zero. Called on pointer-up so paint stops dead. */
  clearVelocity(): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    this.clearProgram.bind();
    gl.uniform1f(this.clearProgram.uniforms.value, 0);
    gl.uniform1i(this.clearProgram.uniforms.uTexture, this.velocity.read.attach(0));
    this.blit(this.velocity.write);
    this.velocity.swap();
  }

  /** Wipe particle mass + velocity to zero. Equivalent to a fresh canvas. */
  clear(): void {
    if (this.initialFailureReason != null) return;
    this.particles.clear();
    this.clearVelocity();
  }

  /**
   * Line-segment splat (the "knife smear"). Given previous and current
   * pointer positions, splat N samples evenly along the segment.
   * @param addDye  When false, only injects velocity (palette-knife mode).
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
    this.splatSegmentPigmentInternal(prevX, prevY, x, y, color, pigmentId, addDye);
  }

  /** Direct pigment-ID segment splat. Pair with splatPigment for new code paths. */
  splatPigmentSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    pigmentId: number,
    addDye: boolean = true,
    countPerSub?: number,
  ): void {
    this.splatSegmentPigmentInternal(
      prevX,
      prevY,
      x,
      y,
      // Velocity injection only needs dx/dy → pass a zero color.
      { r: 0, g: 0, b: 0 },
      pigmentId,
      addDye,
      countPerSub,
    );
  }

  // ---- Frame loop -------------------------------------------------------

  /**
   * Advance the simulation by `dt` seconds. Mirrors the Stam velocity pipeline,
   * then flushes the particle emission queue and advects particles.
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

    // 4. Clear pressure to (PRESSURE * previous pressure) — partial decay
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

    // 7. Advect velocity
    this.advectionProgram.bind();
    gl.uniform2f(
      this.advectionProgram.uniforms.texelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );
    if (!this.caps.supportLinearFiltering) {
      gl.uniform2f(
        this.advectionProgram.uniforms.dyeTexelSize,
        velocity.texelSizeX,
        velocity.texelSizeY,
      );
    }
    const velocityId = velocity.read.attach(0);
    gl.uniform1i(this.advectionProgram.uniforms.uVelocity, velocityId);
    gl.uniform1i(this.advectionProgram.uniforms.uSource, velocityId);
    gl.uniform1f(this.advectionProgram.uniforms.dt, dt);
    gl.uniform1f(this.advectionProgram.uniforms.dissipation, config.VELOCITY_DISSIPATION);
    gl.uniform1f(this.advectionProgram.uniforms.uShearThin, config.SHEAR_THIN);
    this.blit(velocity.write);
    velocity.swap();

    // 8. Flush pending particle emissions (CPU queue → state textures).
    this.particles.flushEmissionQueue();

    // 9. Advect particles.
    this.particles.advect(velocity.read, velocity.texelSizeX, velocity.texelSizeY, dt, this.blit);
  }

  /**
   * Render the deposition buffer to the default framebuffer (the on-screen
   * GLView). Clears deposition to (0,0,0,0), draws all live particles, then
   * runs the display shader.
   */
  render(): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;

    // 1. Clear deposition FBO to (0,0,0,0). Beer-Lambert math depends on
    //    starting from zero absorption / zero thickness each frame.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.deposition.fbo);
    gl.viewport(0, 0, this.deposition.width, this.deposition.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 2. Deposit live particles additively.
    this.particles.deposit(this.deposition);

    // 3. Display pass: read deposition, resolve via Beer-Lambert, encode sRGB.
    gl.disable(gl.BLEND);
    this.displayProgram.bind();
    gl.uniform2f(
      this.displayProgram.uniforms.texelSize,
      1.0 / this.deposition.width,
      1.0 / this.deposition.height,
    );
    gl.uniform1f(this.displayProgram.uniforms.uShading, this.config.SHADING_STRENGTH);
    gl.uniform1f(this.displayProgram.uniforms.uSheen, this.config.WET_SHEEN);
    gl.uniform1f(this.displayProgram.uniforms.uAbsorbScale, this.config.ABSORB_SCALE);
    gl.uniform1f(this.displayProgram.uniforms.uOpacityK, this.config.OPACITY_K);
    gl.uniform1i(this.displayProgram.uniforms.uTexture, this.deposition.attach(0));
    this.blit(null);
  }

  // ---- Internals --------------------------------------------------------

  private injectVelocity(s: SplatInput): void {
    const gl = this.gl;
    const fx = s.x;
    const fy = 1.0 - s.y;
    const dx = s.dx * this.config.SPLAT_FORCE;
    const dy = -s.dy * this.config.SPLAT_FORCE;

    this.splatProgram.bind();
    gl.uniform1i(this.splatProgram.uniforms.uTarget, this.velocity.read.attach(0));
    gl.uniform1f(this.splatProgram.uniforms.aspectRatio, this.aspectRatio);
    gl.uniform2f(this.splatProgram.uniforms.point, fx, fy);
    gl.uniform3f(this.splatProgram.uniforms.color, dx, dy, 0.0);
    gl.uniform1f(
      this.splatProgram.uniforms.radius,
      correctRadius(this.config.SPLAT_RADIUS / 100.0, this.aspectRatio),
    );
    gl.uniform1f(this.splatProgram.uniforms.uYieldStress, this.config.YIELD_STRESS);
    this.blit(this.velocity.write);
    this.velocity.swap();
  }

  /**
   * Emit `count` particles around a (x, y) point with jittered positions
   * inside a small disk. Pushed into the ParticleSystem emission queue;
   * actual upload happens in `step()` via flushEmissionQueue().
   *
   * x/y are in normalized 0..1 with y=0 at TOP (matches gesture-handler).
   * State textures use y=0 at bottom (GL convention), so we flip here once.
   */
  private emitParticles(x: number, y: number, pigmentId: number, count: number): void {
    const radius = (this.config.SPLAT_RADIUS / 100.0) * 0.5;
    const aspect = this.aspectRatio;
    const flippedY = 1.0 - y;
    const intensity = this.config.SPLAT_INTENSITY;
    for (let i = 0; i < count; i++) {
      // Uniform-in-disk jitter via the square-root trick.
      const r = Math.sqrt(Math.random()) * radius;
      const theta = Math.random() * Math.PI * 2;
      const jx = (Math.cos(theta) * r) / aspect; // compensate for aspect on x
      const jy = Math.sin(theta) * r;
      const px = clamp01(x + jx);
      const py = clamp01(flippedY + jy);
      this.particles.emit({
        posX: px,
        posY: py,
        pigmentId,
        mass: intensity,
      });
    }
  }

  private splatSegmentPigmentInternal(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    velocityColor: { r: number; g: number; b: number },
    pigmentId: number,
    addDye: boolean,
    countPerSubOverride?: number,
  ): void {
    const dx = x - prevX;
    const dy = y - prevY;
    const dist = Math.hypot(dx, dy);
    // Splat density: roughly one splat per 0.5% of screen distance.
    // Hard cap to keep frame budget bounded on giant gestures.
    const count = Math.min(32, Math.max(1, Math.ceil(dist / 0.005)));
    const countPerSub = countPerSubOverride ?? this.config.SEGMENT_PARTICLES_PER_SUBSAMPLE;
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / count;
      const sx = prevX + dx * t;
      const sy = prevY + dy * t;
      this.injectVelocity({ x: sx, y: sy, dx, dy, color: velocityColor });
      if (addDye) this.emitParticles(sx, sy, pigmentId, countPerSub);
    }
  }

  private resolvePigmentForColor(color: { r: number; g: number; b: number }): number {
    const key = `${color.r.toFixed(4)},${color.g.toFixed(4)},${color.b.toFixed(4)}`;
    const cached = this.colorToId.get(key);
    if (cached != null) return cached;
    const id = this.registry.register(color);
    this.colorToId.set(key, id);
    return id;
  }
}

function correctRadius(radius: number, aspectRatio: number): number {
  return aspectRatio > 1 ? radius * aspectRatio : radius;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
