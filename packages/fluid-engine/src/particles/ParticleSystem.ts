/*
 * ParticleSystem — GPU pigment particles for the fluid engine.
 *
 * Hybrid architecture (ported from apps/playground/index.html, the canonical
 * reference). Replaces the old Eulerian dye texture's role: pigment lives on
 * GPU particles, particles sample the velocity field and ride the same flow
 * that used to advect dye, particles deposit additively into a PERSISTENT
 * paint canvas every frame they're alive. Mass decays exponentially so a
 * particle's total contribution to the canvas is bounded over its lifetime.
 *
 * Key properties (vs. the prior particle-only attempt):
 *   - Persistent canvas: the deposition buffer is NOT cleared each frame, so
 *     past strokes survive ring-buffer wraps. The "FIFO erasing" of the
 *     particle-only design is gone.
 *   - Mass decay > 0: each frame, every alive particle adds a bit of paint
 *     to the canvas; mass shrinks geometrically so the per-particle total
 *     is finite (~mass_0 / decay). The canvas accumulates; particles don't.
 *   - No GPU→CPU readback. Death is implicit at deposit time: vertex shader
 *     pushes mass<eps particles off-screen via gl_Position.w=0.
 *   - Ring-buffer head walks slots. By the time it wraps to overwrite a
 *     particle, that particle has already burned its deposit into the canvas.
 *
 * State texture layout (RGBA16F):
 *   stateA: (pos.x, pos.y, age, pigmentID)
 *   stateB: (vel.x, vel.y, mass, slot_seed)
 *
 * Frame order (driven by FluidSimulation):
 *   1. flushEmissionQueue()  CPU→GPU texSubImage2D writes new particles
 *   2. advect(velocity, dt)  RK2 position + mass decay (two full-screen passes)
 *   3. deposit(canvas)       drawArrays(POINTS) accumulates into the canvas
 *
 * Used internally by FluidSimulation; not exported from the package public API.
 */

import type { FluidConfig } from '../config';
import {
  particleAdvectAShader,
  particleAdvectBShader,
  particleDepositFragmentShader,
  particleDepositVertexShader,
  particleVertexShader,
} from './particleShaders';
import { PigmentRegistry } from './PigmentRegistry';
import {
  compileShader,
  createDoubleFBO,
  createProgram,
  type DoubleFBO,
  type FBO,
  type GL,
  type ProgramHandle,
  type WebGLCaps,
} from '../webgl';

/** Per-particle emission record built by `emit()` and flushed by the queue. */
export type EmitInput = {
  /** Normalized 0..1 position in GL convention (y=0 at bottom). */
  posX: number;
  posY: number;
  pigmentId: number;
  /** Initial mass (full deposit at unit kernel). */
  mass: number;
};

const SLOT_ATTRIB_LOC = 1;
const F32 = new Float32Array(1);
const U32 = new Uint32Array(F32.buffer);

/**
 * Encode a float to its IEEE 754 half-float bit pattern as a uint16.
 * Position/mass/pigmentID inputs are well within normal range; denormals and
 * overflows are clamped to ±0 / ±inf for safety but never expected in practice.
 *
 * Some WebGL2 implementations refuse `gl.FLOAT` data uploaded into an
 * `RGBA16F` texture even though the spec allows it. Encoding to HALF_FLOAT on
 * the CPU matches the texture's creation type and works everywhere.
 */
function f32ToF16(val: number): number {
  if (val === 0) return 0;
  F32[0] = val;
  const x = U32[0];
  const sign = (x >>> 16) & 0x8000;
  const exp = ((x >>> 23) & 0xff) - 127 + 15;
  if (exp <= 0) return sign; // flush very small / denormal to ±0
  if (exp >= 31) return sign | 0x7c00; // saturate to ±inf
  return sign | (exp << 10) | ((x >>> 13) & 0x3ff);
}

export class ParticleSystem {
  private readonly gl: GL;
  private readonly config: FluidConfig;
  private readonly registry: PigmentRegistry;
  private readonly stateDim: number;

  private stateA!: DoubleFBO;
  private stateB!: DoubleFBO;

  private advectAProgram!: ProgramHandle;
  private advectBProgram!: ProgramHandle;
  private depositProgram!: ProgramHandle;

  /** 1×N RGBA16F texture; texel i holds the absorption (K_r, K_g, K_b, 0) for pigment i. */
  private absorptionLUT!: WebGLTexture;
  private absorptionLUTDirty = true;

  /** Per-particle slot-index VBO: [0, 1, 2, ..., MAX_PARTICLES-1] as floats. */
  private slotVBO!: WebGLBuffer;

  /** Ring-buffer write head. Slot indices [head, head+K) overwritten on emit. */
  private head = 0;

  /** Pending emissions, flushed once per `flushEmissionQueue()` call. */
  private readonly queueA: number[] = []; // flat: [posX, posY, age=0, pigmentID, ...]
  private readonly queueB: number[] = []; // flat: [velX=0, velY=0, mass, seed, ...]

  /** Reused half-float scratch for texSubImage uploads (sized to one state row). */
  private halfScratch: Uint16Array;

  /** CPU-tracked approximate live count, decayed at MASS_DECAY for diagnostics. */
  private liveApprox = 0;

  constructor(gl: GL, caps: WebGLCaps, config: FluidConfig, registry: PigmentRegistry) {
    this.gl = gl;
    this.config = config;
    this.registry = registry;

    const maxParticles = config.MAX_PARTICLES;
    const dim = Math.round(Math.sqrt(maxParticles));
    if (dim * dim !== maxParticles) {
      throw new Error(`MAX_PARTICLES must be a perfect square (got ${maxParticles}, sqrt=${dim}).`);
    }
    this.stateDim = dim;
    this.halfScratch = new Uint16Array(dim * 4);

    this.initFramebuffers(caps);
    this.initShaders();
    this.initSlotVBO();
    this.initAbsorptionLUT(caps);
  }

  private initFramebuffers(caps: WebGLCaps): void {
    const gl = this.gl;
    const rgba = caps.formatRGBA;
    if (rgba == null) throw new Error('ParticleSystem requires RGBA half-float render targets.');

    // State textures use NEAREST: each texel is one particle slot, not a
    // continuous field. Bilinear sampling would smear neighbors meaninglessly.
    this.stateA = createDoubleFBO(
      gl,
      this.stateDim,
      this.stateDim,
      rgba.internalFormat,
      rgba.format,
      caps.halfFloatTexType,
      gl.NEAREST,
    );
    this.stateB = createDoubleFBO(
      gl,
      this.stateDim,
      this.stateDim,
      rgba.internalFormat,
      rgba.format,
      caps.halfFloatTexType,
      gl.NEAREST,
    );
  }

  private initShaders(): void {
    const gl = this.gl;
    const vs = compileShader(gl, gl.VERTEX_SHADER, particleVertexShader);
    const fsAdvectA = compileShader(gl, gl.FRAGMENT_SHADER, particleAdvectAShader);
    const fsAdvectB = compileShader(gl, gl.FRAGMENT_SHADER, particleAdvectBShader);
    this.advectAProgram = createProgram(gl, vs, fsAdvectA);
    this.advectBProgram = createProgram(gl, vs, fsAdvectB);

    const vsDeposit = compileShader(gl, gl.VERTEX_SHADER, particleDepositVertexShader);
    const fsDeposit = compileShader(gl, gl.FRAGMENT_SHADER, particleDepositFragmentShader);
    this.depositProgram = createProgram(gl, vsDeposit, fsDeposit, { aSlot: SLOT_ATTRIB_LOC });
  }

  private initSlotVBO(): void {
    const gl = this.gl;
    const N = this.config.MAX_PARTICLES;
    const slots = new Float32Array(N);
    for (let i = 0; i < N; i++) slots[i] = i;
    const buf = gl.createBuffer();
    if (buf == null) throw new Error('createBuffer returned null');
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, slots, gl.STATIC_DRAW);
    this.slotVBO = buf;
  }

  private initAbsorptionLUT(caps: WebGLCaps): void {
    const gl = this.gl;
    const rgba = caps.formatRGBA;
    if (rgba == null) throw new Error('ParticleSystem requires RGBA half-float render targets.');
    const tex = gl.createTexture();
    if (tex == null) throw new Error('createTexture returned null');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      rgba.internalFormat,
      PigmentRegistry.MAX_PIGMENTS,
      1,
      0,
      rgba.format,
      caps.halfFloatTexType,
      null,
    );
    this.absorptionLUT = tex;
  }

  /**
   * Re-upload the absorption LUT texture from the registry's current state.
   * Called lazily (on the next deposit) when `markLUTDirty()` is invoked or
   * when a new pigment is registered via `markLUTDirty()`. Encoded to
   * half-float on the CPU for portability — see `f32ToF16`.
   */
  private uploadAbsorptionLUT(): void {
    const gl = this.gl;
    const data = this.registry.getAbsorptionRGBA(); // length = MAX_PIGMENTS * 4 floats
    const N = PigmentRegistry.MAX_PIGMENTS;
    const half = new Uint16Array(N * 4);
    for (let i = 0; i < N * 4; i++) half[i] = f32ToF16(data[i]);
    gl.bindTexture(gl.TEXTURE_2D, this.absorptionLUT);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      N,
      1,
      gl.RGBA,
      this.halfFloatTypeFromAbsorption(),
      half,
    );
  }

  /** The texture's storage was created with caps.halfFloatTexType; reuse it for sub-uploads. */
  private halfFloatTypeFromAbsorption(): number {
    // We don't keep a caps reference around; the gl context exposes HALF_FLOAT on WebGL2.
    // WebGL1 fallback paths in this engine don't reach ParticleSystem (constructor throws).
    return (this.gl as unknown as { HALF_FLOAT: number }).HALF_FLOAT;
  }

  /** Mark the LUT as needing re-upload — call after registering a new pigment. */
  markLUTDirty(): void {
    this.absorptionLUTDirty = true;
  }

  // ---- Public API -------------------------------------------------------

  /** Push a single emission onto the queue. Flushed at the next `flushEmissionQueue()`. */
  emit(input: EmitInput): void {
    const maxPerFrame = Math.floor(this.config.MAX_PARTICLES / 4);
    if (this.queueA.length / 4 >= maxPerFrame) return; // back-pressure
    this.queueA.push(input.posX, input.posY, 0, input.pigmentId);
    this.queueB.push(0, 0, input.mass, Math.random());
    this.liveApprox++;
  }

  /**
   * Emit a cluster of particles in a disk (or anisotropic ellipse for knife
   * mode) centered on (x, y) in DOM-y-down coords. Mirrors the playground's
   * emitParticlesDisk semantics.
   *
   * @param dirX, dirY  Stroke direction (unit-ish). Zero for taps.
   * @param isKnife     When true, the disk is squeezed along stroke direction
   *                    and stretched perpendicular — knife footprint shape.
   * @param aspectRatio gl.drawingBufferWidth / gl.drawingBufferHeight.
   */
  emitDisk(
    x: number,
    y: number,
    pigmentId: number,
    count: number,
    dirX: number,
    dirY: number,
    isKnife: boolean,
    aspectRatio: number,
  ): void {
    const baseR = Math.sqrt(this.config.SPLAT_RADIUS / 100);
    const dirLen = Math.hypot(dirX, dirY);
    const useDir = dirLen > 1e-6;
    const aniso = useDir && isKnife ? 1 : 0;
    const halfAlong = baseR / Math.sqrt(1 + 2 * aniso);
    const halfAcross = baseR / Math.sqrt(1 - 0.4 * aniso);
    const ux = useDir ? dirX / dirLen : 1;
    const uy = useDir ? dirY / dirLen : 0;
    const flippedY = 1 - y; // DOM y-down → GL y-up
    const mass = this.config.SPLAT_INTENSITY;
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random());
      const u = Math.cos(theta) * r;
      const v = Math.sin(theta) * r;
      const a = u * halfAlong;
      const b = v * halfAcross;
      const offX = a * ux + b * -uy;
      const offY = a * uy + b * ux;
      const px = clamp01(x + offX / aspectRatio);
      const py = clamp01(flippedY + offY);
      this.emit({ posX: px, posY: py, pigmentId, mass });
    }
  }

  /** Approximate count of particles with non-trivial mass. CPU-tracked, lossy. */
  approxLiveCount(): number {
    return this.liveApprox;
  }

  /** Diameter (and height) of the square state textures. */
  stateTextureDim(): number {
    return this.stateDim;
  }

  /**
   * Upload pending emissions into the read-side state textures so they're
   * picked up by the next advect pass. Advances the ring head, splitting
   * across the wrap boundary if needed.
   */
  flushEmissionQueue(): void {
    const count = this.queueA.length / 4;
    if (count === 0) return;
    const N = this.config.MAX_PARTICLES;
    const dataA = new Float32Array(this.queueA);
    const dataB = new Float32Array(this.queueB);

    const tail = N - this.head;
    if (count <= tail) {
      this.uploadRange(this.stateA.read.texture, dataA, 0, this.head, count);
      this.uploadRange(this.stateB.read.texture, dataB, 0, this.head, count);
    } else {
      this.uploadRange(this.stateA.read.texture, dataA, 0, this.head, tail);
      this.uploadRange(this.stateB.read.texture, dataB, 0, this.head, tail);
      this.uploadRange(this.stateA.read.texture, dataA, tail, 0, count - tail);
      this.uploadRange(this.stateB.read.texture, dataB, tail, 0, count - tail);
    }
    this.head = (this.head + count) % N;
    this.queueA.length = 0;
    this.queueB.length = 0;
  }

  /**
   * Run advect passes: integrate position (stateA) and decay mass (stateB).
   * Caller passes the velocity FBO and the blit fn it already manages.
   */
  advect(
    velocityRead: FBO,
    velocityTexelSizeX: number,
    velocityTexelSizeY: number,
    dt: number,
    blit: (target: FBO | null, clear?: boolean) => void,
  ): void {
    const gl = this.gl;
    gl.disable(gl.BLEND);

    // 1. Advect stateA (positions, age).
    this.advectAProgram.bind();
    gl.uniform1i(this.advectAProgram.uniforms.uStateA, this.stateA.read.attach(0));
    gl.uniform1i(this.advectAProgram.uniforms.uVelocity, velocityRead.attach(1));
    gl.uniform2f(
      this.advectAProgram.uniforms.uVelocityTexelSize,
      velocityTexelSizeX,
      velocityTexelSizeY,
    );
    gl.uniform1f(this.advectAProgram.uniforms.uDt, dt);
    gl.uniform1f(this.advectAProgram.uniforms.uVelocityGain, this.config.PARTICLE_VELOCITY_GAIN);
    blit(this.stateA.write);
    this.stateA.swap();

    // 2. Advect stateB (mass decay, velocity snapshot).
    this.advectBProgram.bind();
    gl.uniform1i(this.advectBProgram.uniforms.uStateA, this.stateA.read.attach(0));
    gl.uniform1i(this.advectBProgram.uniforms.uStateB, this.stateB.read.attach(1));
    gl.uniform1i(this.advectBProgram.uniforms.uVelocity, velocityRead.attach(2));
    gl.uniform1f(this.advectBProgram.uniforms.uDt, dt);
    gl.uniform1f(this.advectBProgram.uniforms.uMassDecay, this.config.MASS_DECAY);
    blit(this.stateB.write);
    this.stateB.swap();

    // CPU live-count tracking mirrors the GPU decay.
    this.liveApprox = this.liveApprox * Math.exp(-this.config.MASS_DECAY * dt);
  }

  /**
   * Draw all particles as point sprites into `canvas` with additive blending.
   * The caller's persistent paint canvas (NOT cleared per-frame); this method
   * just adds to whatever's already there.
   *
   * `quadVbo` is the engine's shared full-screen-quad VBO at attribute 0; we
   * rebind it after this method so the next blit() call works normally.
   */
  deposit(canvas: FBO, quadVbo: WebGLBuffer): void {
    const gl = this.gl;

    if (this.absorptionLUTDirty) {
      this.uploadAbsorptionLUT();
      this.absorptionLUTDirty = false;
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    this.depositProgram.bind();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.slotVBO);
    gl.vertexAttribPointer(SLOT_ATTRIB_LOC, 1, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(SLOT_ATTRIB_LOC);

    gl.uniform1i(this.depositProgram.uniforms.uStateA, this.stateA.read.attach(0));
    gl.uniform1i(this.depositProgram.uniforms.uStateB, this.stateB.read.attach(1));
    // LUT on texture unit 2 (state textures occupy 0 and 1).
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.absorptionLUT);
    gl.uniform1i(this.depositProgram.uniforms.uAbsorptionLUT, 2);
    gl.uniform1f(this.depositProgram.uniforms.uStateDim, this.stateDim);
    gl.uniform1f(this.depositProgram.uniforms.uSpritePx, this.config.SPRITE_PX);
    gl.uniform1f(this.depositProgram.uniforms.uDeadThreshold, 0.01);

    gl.bindFramebuffer(gl.FRAMEBUFFER, canvas.fbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.drawArrays(gl.POINTS, 0, this.config.MAX_PARTICLES);

    gl.disableVertexAttribArray(SLOT_ATTRIB_LOC);
    gl.disable(gl.BLEND);

    // Restore attribute 0 to the engine's shared quad VBO. (vertexAttribPointer
    // captures the bound ARRAY_BUFFER; we changed it to slotVBO above.)
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  /**
   * Zero all particle mass and reset the ring head. Doesn't touch positions;
   * the deposit shader culls dead particles by mass<eps anyway. The persistent
   * paint canvas is owned by FluidSimulation — it clears that separately.
   */
  clear(): void {
    const gl = this.gl;
    const N = this.config.MAX_PARTICLES;
    const dim = this.stateDim;
    const zeros = new Uint16Array(N * 4); // Uint16 zeros are valid half-float zeros.
    const type = this.halfFloatTypeFromAbsorption();
    gl.bindTexture(gl.TEXTURE_2D, this.stateB.read.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, dim, dim, gl.RGBA, type, zeros);
    gl.bindTexture(gl.TEXTURE_2D, this.stateB.write.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, dim, dim, gl.RGBA, type, zeros);
    this.head = 0;
    this.queueA.length = 0;
    this.queueB.length = 0;
    this.liveApprox = 0;
  }

  // ---- Internals --------------------------------------------------------

  /**
   * Write `count` particles' worth of floats from `data[dataOffsetParticles*4..]`
   * into `tex` starting at ring slot `startSlot`. Splits across row boundaries
   * as needed. Caller guarantees no ring wrap inside one call (handled by
   * flushEmissionQueue, which issues two calls for wrap cases).
   */
  private uploadRange(
    tex: WebGLTexture,
    data: Float32Array,
    dataOffsetParticles: number,
    startSlot: number,
    count: number,
  ): void {
    const gl = this.gl;
    const W = this.stateDim;
    const type = this.halfFloatTypeFromAbsorption();
    gl.bindTexture(gl.TEXTURE_2D, tex);

    let written = 0;
    let cursorSlot = startSlot;
    while (written < count) {
      const row = Math.floor(cursorSlot / W);
      const col = cursorSlot - row * W;
      const remainInRow = W - col;
      const thisRow = Math.min(count - written, remainInRow);
      const srcStart = (dataOffsetParticles + written) * 4;
      const scratch =
        thisRow * 4 <= this.halfScratch.length ? this.halfScratch : new Uint16Array(thisRow * 4);
      for (let i = 0; i < thisRow * 4; i++) scratch[i] = f32ToF16(data[srcStart + i]);
      const slice = scratch.subarray(0, thisRow * 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, col, row, thisRow, 1, gl.RGBA, type, slice);
      written += thisRow;
      cursorSlot += thisRow;
    }
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
