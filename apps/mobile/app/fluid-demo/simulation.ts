/*
 * Stable-fluids simulator (Stam-style: curl → vorticity → divergence →
 * pressure projection → gradient subtract → advection of velocity, then dye)
 * tuned for paint behavior rather than smoke.
 *
 * Knobs that matter for paint feel:
 *   - VELOCITY_DISSIPATION  high  → paint decelerates fast (sticky)
 *   - DENSITY_DISSIPATION   low   → paint stays where you put it (no fade)
 *   - CURL                  low   → no spontaneous swirling (paint is not smoke)
 *   - PRESSURE_ITERATIONS   ~20   → incompressibility, gives the smear feel
 *
 * See ./README.md for the full rationale on stable-fluids-for-paint and what
 * the alternatives (SPH, MPM) would buy us.
 *
 * Ported from PavelDoGreat/WebGL-Fluid-Simulation (MIT, 2017).
 */

import {
  advectionShader,
  baseVertexShader,
  clearShader,
  curlShader,
  displayShader,
  divergenceShader,
  gradientSubtractShader,
  paintSplatShader,
  pressureShader,
  splatShader,
  vorticityShader,
} from './shaders';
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

export type FluidConfig = {
  SIM_RESOLUTION: number;
  DYE_RESOLUTION: number;
  // Paint-feel defaults. Tuned in the web demo, baked back here.
  // See README.md for the rationale.
  DENSITY_DISSIPATION: number;
  VELOCITY_DISSIPATION: number;
  PRESSURE: number;
  PRESSURE_ITERATIONS: number;
  CURL: number;
  SPLAT_RADIUS: number;
  SPLAT_FORCE: number;
  // Paint-mixing knobs (added after the web-demo tuning session)
  SPLAT_INTENSITY: number; // global multiplier on paint linear-RGB values
  MIX_STRENGTH: number; // 1.0 = strict layer, 0.5 = wet 50-50 mix, near 0 = barely tints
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
  DENSITY_DISSIPATION: 0, // paint never fades on its own
  VELOCITY_DISSIPATION: 5.2, // sticky, paint stops fast
  PRESSURE: 0.8,
  PRESSURE_ITERATIONS: 20,
  CURL: 0, // no spontaneous swirling
  SPLAT_RADIUS: 0.18,
  SPLAT_FORCE: 4600, // hefty push for knife/brush feel
  SPLAT_INTENSITY: 1.0,
  MIX_STRENGTH: 0.15, // strong wet-on-wet mixing
  BRUSH_SHAPE: 0.6, // elongated brush/knife stamp shape
  SHADING_STRENGTH: 1.0, // full diffuse-gradient shading on contours
  EDGE_CLARITY: 1.0, // crisp anti-aliased edges (no soft halo)
  WET_SHEEN: 0.2, // subtle wet-paint specular highlight
  SHEAR_THIN: 0, // Newtonian for now — feature available but off
  YIELD_STRESS: 0, // ditto
  IDLE_FREEZE_MS: 200,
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

export type Splat = {
  // All normalized 0..1 in screen coordinates (origin = top-left, like RN gesture).
  x: number;
  y: number;
  // Delta in normalized space (per-segment for a line splat).
  dx: number;
  dy: number;
  // Linear-RGB color, intensity-scaled (typically 0.3-1.5 for HDR splat).
  color: { r: number; g: number; b: number };
};

export class FluidSimulation {
  private readonly gl: GL;
  private readonly caps: WebGLCaps;
  private readonly config: FluidConfig;

  private dye!: DoubleFBO;
  private velocity!: DoubleFBO;
  private divergence!: FBO;
  private curl!: FBO;
  private pressure!: DoubleFBO;

  private blit: (target: FBO | null, clear?: boolean) => void;

  private clearProgram!: ProgramHandle;
  private splatProgram!: ProgramHandle; // velocity splat (additive)
  private paintProgram!: ProgramHandle; // dye splat (wet-on-wet mix)
  private advectionProgram!: ProgramHandle;
  private divergenceProgram!: ProgramHandle;
  private curlProgram!: ProgramHandle;
  private vorticityProgram!: ProgramHandle;
  private pressureProgram!: ProgramHandle;
  private gradientSubtractProgram!: ProgramHandle;
  private displayProgram!: ProgramHandle;

  // Aspect ratio of the on-screen drawing buffer. Used by splat shader.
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
      dyeWidth: this.dye?.width ?? 0,
      dyeHeight: this.dye?.height ?? 0,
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
    const fsPaint = compileShader(gl, gl.FRAGMENT_SHADER, paintSplatShader);
    const fsAdvect = compileShader(gl, gl.FRAGMENT_SHADER, advectionShader, manualFilter);
    const fsDiv = compileShader(gl, gl.FRAGMENT_SHADER, divergenceShader);
    const fsCurl = compileShader(gl, gl.FRAGMENT_SHADER, curlShader);
    const fsVort = compileShader(gl, gl.FRAGMENT_SHADER, vorticityShader);
    const fsPress = compileShader(gl, gl.FRAGMENT_SHADER, pressureShader);
    const fsGrad = compileShader(gl, gl.FRAGMENT_SHADER, gradientSubtractShader);
    const fsDisplay = compileShader(gl, gl.FRAGMENT_SHADER, displayShader);

    this.clearProgram = createProgram(gl, vs, fsClear);
    this.splatProgram = createProgram(gl, vs, fsSplat);
    this.paintProgram = createProgram(gl, vs, fsPaint);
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
    const dyeRes = getResolution(gl, this.config.DYE_RESOLUTION);
    const texType = caps.halfFloatTexType;
    const rgba = caps.formatRGBA;
    const rg = caps.formatRG ?? rgba;
    const r = caps.formatR ?? rgba;
    const filtering = caps.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    gl.disable(gl.BLEND);

    this.dye = createDoubleFBO(
      gl,
      dyeRes.width,
      dyeRes.height,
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

  /**
   * Apply a single splat. `splat()` injects both velocity (from dx/dy) and
   * dye color into the respective fields at point (x, y).
   *
   * Coordinates: x,y are normalized 0..1 in screen space with y=0 at the TOP
   * (matches RN gesture-handler). We flip Y inside this method so the splat
   * lands at the right place in the dye texture (which has y=0 at bottom).
   */
  splat(s: Splat): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    const fx = s.x;
    const fy = 1.0 - s.y; // flip Y to GL convention
    const dx = s.dx * this.config.SPLAT_FORCE;
    const dy = -s.dy * this.config.SPLAT_FORCE; // flip dy with y

    // Velocity: additive splat — forces stack naturally, gated by yield stress.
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

    // Stroke direction (unit vector in vUv space). Y is flipped to match the
    // shader's coordinate system where the splat point was also Y-flipped.
    // Zero direction (taps) → shader falls back to circular stamp.
    const segLen = Math.hypot(s.dx, s.dy);
    const dirX = segLen > 1e-6 ? s.dx / segLen : 0;
    const dirY = segLen > 1e-6 ? -s.dy / segLen : 0;

    // Dye: wet-on-wet paint splat — covers and mixes, never accumulates to white.
    this.paintProgram.bind();
    gl.uniform1i(this.paintProgram.uniforms.uTarget, this.dye.read.attach(0));
    gl.uniform1f(this.paintProgram.uniforms.aspectRatio, this.aspectRatio);
    gl.uniform2f(this.paintProgram.uniforms.point, fx, fy);
    gl.uniform3f(this.paintProgram.uniforms.color, s.color.r, s.color.g, s.color.b);
    gl.uniform1f(
      this.paintProgram.uniforms.radius,
      correctRadius(this.config.SPLAT_RADIUS / 100.0, this.aspectRatio),
    );
    gl.uniform1f(this.paintProgram.uniforms.uMixStrength, this.config.MIX_STRENGTH);
    gl.uniform2f(this.paintProgram.uniforms.uStrokeDir, dirX, dirY);
    gl.uniform1f(this.paintProgram.uniforms.uBrushShape, this.config.BRUSH_SHAPE);
    this.blit(this.dye.write);
    this.dye.swap();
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

  /**
   * Line-segment splat (the "knife smear"). Given previous and current
   * pointer positions, splat N samples evenly along the segment. This is what
   * makes fast strokes look like continuous smears instead of pearled dots.
   */
  splatSegment(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    color: { r: number; g: number; b: number },
  ): void {
    const dx = x - prevX;
    const dy = y - prevY;
    const dist = Math.hypot(dx, dy);
    // Splat density: roughly one splat per 0.5% of screen distance.
    // Hard cap to keep frame budget bounded on giant gestures.
    const count = Math.min(32, Math.max(1, Math.ceil(dist / 0.005)));
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / count;
      const sx = prevX + dx * t;
      const sy = prevY + dy * t;
      this.splat({ x: sx, y: sy, dx, dy, color });
    }
  }

  /**
   * Advance the simulation by `dt` seconds. Mirrors Dobryakov's step():
   * curl → vorticity → divergence → clear → pressure (Jacobi) → grad-subtract
   * → advect velocity → advect dye.
   */
  step(dt: number): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    const { velocity, divergence, curl, pressure, dye, config } = this;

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
    // Shear-thin ONLY on velocity advection. Applying it to dye would
    // dissolve color when motion slows. See README for the rationale.
    gl.uniform1f(this.advectionProgram.uniforms.uShearThin, config.SHEAR_THIN);
    this.blit(velocity.write);
    velocity.swap();

    // 8. Advect dye
    if (!this.caps.supportLinearFiltering) {
      gl.uniform2f(this.advectionProgram.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
    }
    gl.uniform1i(this.advectionProgram.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(this.advectionProgram.uniforms.uSource, dye.read.attach(1));
    gl.uniform1f(this.advectionProgram.uniforms.dissipation, config.DENSITY_DISSIPATION);
    gl.uniform1f(this.advectionProgram.uniforms.uShearThin, 0.0);
    this.blit(dye.write);
    dye.swap();
  }

  /**
   * Render the dye field to the default framebuffer (the on-screen GLView).
   * Uses shading derived from dye-density gradients for a wet-paint look.
   */
  render(): void {
    if (this.initialFailureReason != null) return;
    const gl = this.gl;
    gl.disable(gl.BLEND);
    this.displayProgram.bind();
    gl.uniform2f(
      this.displayProgram.uniforms.texelSize,
      1.0 / gl.drawingBufferWidth,
      1.0 / gl.drawingBufferHeight,
    );
    gl.uniform1f(this.displayProgram.uniforms.uShading, this.config.SHADING_STRENGTH);
    gl.uniform1f(this.displayProgram.uniforms.uClarity, this.config.EDGE_CLARITY);
    gl.uniform1f(this.displayProgram.uniforms.uSheen, this.config.WET_SHEEN);
    gl.uniform1i(this.displayProgram.uniforms.uTexture, this.dye.read.attach(0));
    this.blit(null);
  }
}

function correctRadius(radius: number, aspectRatio: number): number {
  return aspectRatio > 1 ? radius * aspectRatio : radius;
}
