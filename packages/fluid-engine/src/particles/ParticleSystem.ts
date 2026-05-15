/*
 * ParticleSystem — GPU pigment particles for the fluid engine.
 *
 * Stage 1 of the pigment-particle refactor. Replaces the old Eulerian dye
 * texture. Each particle carries a single pigment ID + mass; particles sample
 * the velocity field and ride the same flow that used to advect dye. At
 * deposit time, additively accumulates (mass*absorption, mass*thickness)
 * into a deposition buffer that the display shader resolves via Beer-Lambert.
 *
 * Key properties:
 *   - Pigment identity preserved per-particle during transport. Lossy at the
 *     deposit step (mass-weight-averaged into one texel) — but order-
 *     independent and physically grounded, which is the architectural step
 *     up from the dye grid (lossy AND order-dependent AND unphysical).
 *   - No GPU→CPU readback. Death is implicit: mass < threshold particles get
 *     pushed off-screen in the deposit vertex shader and rasterized away.
 *   - Ring-buffer write head. New particles overwrite oldest slots. Wrap
 *     time MUST exceed visible lifetime — see config.ts.
 *
 * State texture layout (RGBA16F, 256x256 by default = 65,536 particles):
 *   stateA: (pos.x, pos.y, age, pigmentID)
 *   stateB: (vel.x, vel.y, mass, slot_seed)
 *
 * Frame order:
 *   1. flushEmissionQueue()  CPU→GPU texSubImage2D writes new particles
 *   2. advect(velocity, dt)  full-screen passes update stateA + stateB
 *   3. deposit(target)       drawArrays(POINTS) accumulates into target
 *
 * Used by FluidSimulation; not exported from the package public API.
 */

import type { FluidConfig } from '../config';
import {
  particleAdvectAShader,
  particleAdvectBShader,
  particleAdvectVertexShader,
  particleDepositFragmentShader,
  particleDepositVertexShader,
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
  /** Normalized 0..1 position (texture space; same as state-texture pos). */
  posX: number;
  posY: number;
  pigmentId: number;
  /** Initial mass (1.0 = full opacity at deposit). */
  mass: number;
};

const SLOT_ATTRIB_LOC = 1;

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

  /** Per-particle slot-index VBO: [0, 1, 2, ..., MAX_PARTICLES-1] as floats. */
  private slotVBO!: WebGLBuffer;

  /** Ring-buffer write head. Slot indices [head, head+K) overwritten on emit. */
  private head = 0;

  /** Pending emissions, flushed once per `flushEmissionQueue()` call. */
  private readonly queueA: number[] = []; // flat: [posX, posY, age=0, pigmentID, ...]
  private readonly queueB: number[] = []; // flat: [velX=0, velY=0, mass, seed, ...]

  /** CPU-tracked approximate live count (decays with mass). */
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

    // Ring-wrap invariant assertion (dev sanity check). Peak emission per
    // frame at 60Hz vs visible lifetime to mass-threshold 0.05.
    const peakPerFrame = Math.max(
      config.PARTICLES_PER_SPLAT,
      32 * config.SEGMENT_PARTICLES_PER_SUBSAMPLE,
    );
    const wrapSeconds = maxParticles / (peakPerFrame * 60);
    const visibleLifetime = Math.log(1 / 0.05) / config.MASS_DECAY;
    if (wrapSeconds < visibleLifetime) {
      // Loud warning, not a throw — caller may have intentionally tuned this.
      // eslint-disable-next-line no-console
      console.warn(
        `[fluid-engine] Ring-wrap (${wrapSeconds.toFixed(2)}s) shorter than visible lifetime ` +
          `(${visibleLifetime.toFixed(2)}s). Strokes may dim mid-paint. ` +
          `Raise MAX_PARTICLES or MASS_DECAY.`,
      );
    }

    this.initFramebuffers(caps);
    this.initShaders();
    this.initSlotVBO();
  }

  private initFramebuffers(caps: WebGLCaps): void {
    const gl = this.gl;
    const rgba = caps.formatRGBA;
    if (rgba == null) throw new Error('ParticleSystem requires RGBA half-float render targets.');

    // State textures use NEAREST filtering: each texel is one particle slot,
    // not a continuous field. Bilinear sampling would smear neighboring slots
    // together, which is meaningless and wrong.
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
    const vs = compileShader(gl, gl.VERTEX_SHADER, particleAdvectVertexShader);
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

  // ---- Public API -------------------------------------------------------

  /** Push a single emission onto the queue. Flushed at the next `flushEmissionQueue()`. */
  emit(input: EmitInput): void {
    const maxPerFrame = Math.floor(this.config.MAX_PARTICLES / 4);
    if (this.queueA.length / 4 >= maxPerFrame) return; // back-pressure
    this.queueA.push(input.posX, input.posY, 0, input.pigmentId);
    this.queueB.push(0, 0, input.mass, Math.random());
    this.liveApprox++;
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
   * picked up by the next advect pass. Advances the ring head.
   */
  flushEmissionQueue(): void {
    const count = this.queueA.length / 4;
    if (count === 0) return;
    const N = this.config.MAX_PARTICLES;

    const dataA = new Float32Array(this.queueA);
    const dataB = new Float32Array(this.queueB);

    // Ring wrap: split into two writes if the run crosses the buffer end.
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
   * Caller passes the velocity texture handle; the caller already owns the
   * blitter and quad-VBO state, so we use them through the passed `blit` fn.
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

    // 1. Advect stateA (positions).
    this.advectAProgram.bind();
    gl.uniform1i(this.advectAProgram.uniforms.uStateA, this.stateA.read.attach(0));
    gl.uniform1i(this.advectAProgram.uniforms.uVelocity, velocityRead.attach(1));
    gl.uniform2f(
      this.advectAProgram.uniforms.uVelocityTexelSize,
      velocityTexelSizeX,
      velocityTexelSizeY,
    );
    gl.uniform1f(this.advectAProgram.uniforms.uDt, dt);
    blit(this.stateA.write);
    this.stateA.swap();

    // 2. Advect stateB (mass decay + velocity snapshot).
    this.advectBProgram.bind();
    gl.uniform1i(this.advectBProgram.uniforms.uStateA, this.stateA.read.attach(0));
    gl.uniform1i(this.advectBProgram.uniforms.uStateB, this.stateB.read.attach(1));
    gl.uniform1i(this.advectBProgram.uniforms.uVelocity, velocityRead.attach(2));
    gl.uniform1f(this.advectBProgram.uniforms.uDt, dt);
    gl.uniform1f(this.advectBProgram.uniforms.uMassDecay, this.config.MASS_DECAY);
    blit(this.stateB.write);
    this.stateB.swap();

    // Decay the live-approx counter at the same rate. Lossy CPU estimate.
    this.liveApprox = this.liveApprox * Math.exp(-this.config.MASS_DECAY * dt);
  }

  /**
   * Draw all particles as point sprites into `target` with additive blending.
   * Caller is responsible for clearing `target` before calling (we don't, so
   * that the same target could in principle accumulate multiple deposit
   * passes — though current usage clears once per frame in FluidSimulation).
   */
  deposit(target: FBO): void {
    const gl = this.gl;
    const program = this.depositProgram;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    program.bind();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.slotVBO);
    gl.vertexAttribPointer(SLOT_ATTRIB_LOC, 1, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(SLOT_ATTRIB_LOC);

    gl.uniform1i(program.uniforms.uStateA, this.stateA.read.attach(0));
    gl.uniform1i(program.uniforms.uStateB, this.stateB.read.attach(1));
    gl.uniform1f(program.uniforms.uStateDim, this.stateDim);
    gl.uniform1f(program.uniforms.uSpritePx, this.config.SPRITE_PX);
    gl.uniform1f(program.uniforms.uDeadThreshold, 0.01);

    // uAbsorption[64] is laid out as 64 vec3 = 192 floats. gl.uniform3fv handles
    // the array form when the location is the [0] entry.
    const abs = this.registry.getAbsorptionArray();
    const loc = program.uniforms['uAbsorption[0]'];
    if (loc != null) {
      gl.uniform3fv(loc, abs);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.width, target.height);
    gl.drawArrays(gl.POINTS, 0, this.config.MAX_PARTICLES);

    gl.disableVertexAttribArray(SLOT_ATTRIB_LOC);
    gl.disable(gl.BLEND);
  }

  /**
   * Zero all particle mass (immediate canvas clear). Position/age/pigmentID
   * are left intact — they're meaningless when mass=0 since the deposit
   * shader culls dead particles.
   */
  clear(): void {
    const gl = this.gl;
    const N = this.config.MAX_PARTICLES;
    const dim = this.stateDim;
    // Build a zeroed RGBA16F-compatible image for stateB; stateA can stay as-is.
    const zeros = new Float32Array(N * 4);
    gl.bindTexture(gl.TEXTURE_2D, this.stateB.read.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, dim, dim, gl.RGBA, gl.FLOAT, zeros);
    gl.bindTexture(gl.TEXTURE_2D, this.stateB.write.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, dim, dim, gl.RGBA, gl.FLOAT, zeros);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.head = 0;
    this.queueA.length = 0;
    this.queueB.length = 0;
    this.liveApprox = 0;
  }

  // ---- Internals --------------------------------------------------------

  /**
   * Write `count` particles' worth of floats from `data[dataOffsetParticles*4..]`
   * into `tex` starting at ring slot `startSlot`. Splits across row boundaries
   * as needed. The caller guarantees no ring wrap inside one call.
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
    gl.bindTexture(gl.TEXTURE_2D, tex);

    let written = 0;
    let cursorSlot = startSlot;
    while (written < count) {
      const row = Math.floor(cursorSlot / W);
      const col = cursorSlot - row * W;
      const remainInRow = W - col;
      const thisRow = Math.min(count - written, remainInRow);
      const srcStart = (dataOffsetParticles + written) * 4;
      const slice = data.subarray(srcStart, srcStart + thisRow * 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, col, row, thisRow, 1, gl.RGBA, gl.FLOAT, slice);
      written += thisRow;
      cursorSlot += thisRow;
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
}
