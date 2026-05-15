/*
 * GLSL shaders for the GPU particle pigment system.
 *
 * Stays in GLSL ES 1.00 to match the rest of the engine. WebGL2 contexts
 * support `texture2D` in vertex shaders (gl_MaxVertexTextureImageUnits ≥ 16
 * is guaranteed) and dynamic indexing of non-sampler uniform arrays in
 * fragment shaders. The plan explicitly avoids `texelFetch` (GLSL ES 3.00)
 * for expo-gl compatibility — we compute UVs by hand.
 *
 * Shader set:
 *   - particleAdvectAShader  full-screen pass over stateA (pos, age, pigmentID)
 *   - particleAdvectBShader  full-screen pass over stateB (vel, mass, seed)
 *   - particleDepositVertex  per-particle vertex pass for deposition (POINTS)
 *   - particleDepositFragment per-particle point-sprite fragment pass
 *
 * State texture layout (RGBA16F):
 *   stateA: (pos.x, pos.y, age, pigmentID)
 *   stateB: (vel.x, vel.y, mass, slot_seed)
 *
 * Position is in [0,1] (normalized texture coords); velocity uniform is in
 * pixels-per-second to match the existing advection shader's convention.
 */

const PARTICLE_VERTEX_BASE = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;
void main () {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const particleAdvectVertexShader = PARTICLE_VERTEX_BASE;

/**
 * Advect stateA: integrate position via RK2 sample of velocity field; bump age.
 * pigmentID passes through unchanged.
 *
 * Boundary handling: clamp position to [0,1]. Don't kill particles at borders
 * — match existing dye-clamp behavior so mass is preserved and pressure
 * projection can push paint back inward.
 */
export const particleAdvectAShader = `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uStateA;
uniform sampler2D uVelocity;
uniform vec2 uVelocityTexelSize;
uniform float uDt;

void main () {
  vec4 a = texture2D(uStateA, vUv);
  vec2 pos = a.xy;
  float age = a.z;
  float pigmentID = a.w;

  // RK2 midpoint integrator. Velocity is in pixels-per-second in the sim grid;
  // multiply by texelSize to convert to fraction-of-texture per second.
  vec2 v0 = texture2D(uVelocity, pos).xy;
  vec2 mid = pos + 0.5 * uDt * v0 * uVelocityTexelSize;
  vec2 v1 = texture2D(uVelocity, clamp(mid, 0.0, 1.0)).xy;
  vec2 newPos = pos + uDt * v1 * uVelocityTexelSize;
  newPos = clamp(newPos, 0.0, 1.0);

  gl_FragColor = vec4(newPos, age + uDt, pigmentID);
}
`;

/**
 * Advect stateB: store latest sampled velocity (for diagnostics / future
 * sheen); decay mass exponentially. slot_seed passes through unchanged.
 */
export const particleAdvectBShader = `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uStateA;
uniform sampler2D uStateB;
uniform sampler2D uVelocity;
uniform float uDt;
uniform float uMassDecay;

void main () {
  vec4 a = texture2D(uStateA, vUv);
  vec4 b = texture2D(uStateB, vUv);
  vec2 pos = a.xy;
  vec2 newVel = texture2D(uVelocity, pos).xy;
  float newMass = b.z * exp(-uMassDecay * uDt);
  gl_FragColor = vec4(newVel, newMass, b.w);
}
`;

/**
 * Vertex shader for the deposit pass. Drawn as POINTS with aSlot in [0..N-1].
 * Reads state textures by computing the slot's UV from the W/H of the state
 * texture (256 default → 256×256 = 65k slots).
 *
 * gl_PointSize is clamped to [1, 64] — some mobile GPUs cap point sprites at
 * 64 silently, so we match that cap explicitly. For deposits that visually
 * exceed 64px, draw multiple overlapping half-size particles (which is more
 * physically correct anyway: thick paint is many grains, not one giant one).
 *
 * Particles with mass below uDeadThreshold are pushed off-screen (gl_Position
 * with w=0) so they cost nothing to rasterize.
 */
export const particleDepositVertexShader = `
precision highp float;
precision highp sampler2D;
attribute float aSlot;
uniform sampler2D uStateA;
uniform sampler2D uStateB;
uniform float uStateDim;       // sqrt(MAX_PARTICLES); state textures are uStateDim x uStateDim
uniform float uSpritePx;
uniform float uDeadThreshold;
varying float vPigmentID;
varying float vMass;

void main () {
  float dim = uStateDim;
  float row = floor(aSlot / dim);
  float col = aSlot - row * dim;
  vec2 stateUv = vec2((col + 0.5) / dim, (row + 0.5) / dim);

  vec4 a = texture2D(uStateA, stateUv);
  vec4 b = texture2D(uStateB, stateUv);
  vec2 pos = a.xy;
  float pigmentID = a.w;
  float mass = b.z;

  vPigmentID = pigmentID;
  vMass = mass;

  if (mass < uDeadThreshold) {
    // Push off-screen with degenerate w. Rasterizer culls.
    gl_Position = vec4(0.0, 0.0, 0.0, 0.0);
    gl_PointSize = 0.0;
    return;
  }

  // pos in [0,1] → NDC in [-1,1]. y flip is unnecessary because the deposit
  // FBO has the same y-up convention as the velocity/dye fields.
  vec2 ndc = pos * 2.0 - 1.0;
  gl_Position = vec4(ndc, 0.0, 1.0);
  gl_PointSize = clamp(uSpritePx * sqrt(mass), 1.0, 64.0);
}
`;

/**
 * Fragment shader for the deposit pass. Each point-sprite pixel writes:
 *   RGB = mass * kernel(d) * absorption[pigmentID]   (Beer-Lambert in log space)
 *   A   = mass * kernel(d)                            (thickness contribution)
 * via additive blending (gl.blendFunc(ONE, ONE)). The display pass later does:
 *   reflectance = exp(-RGB / A)
 *   alpha       = 1 - exp(-A * OPACITY_K)
 *
 * Kernel: Gaussian-ish soft falloff from gl_PointCoord. Center = (0.5, 0.5);
 * distance is normalized to [0,1] at the sprite corners; kernel goes to ~0
 * at the corners so the sprite is round-ish, not square.
 *
 * uAbsorption is laid out as 64 vec3 entries packed as 192 floats.
 */
export const particleDepositFragmentShader = `
precision highp float;
uniform vec3 uAbsorption[64];
varying float vPigmentID;
varying float vMass;

void main () {
  vec2 c = gl_PointCoord - vec2(0.5);
  float r2 = dot(c, c) * 4.0; // r2 ∈ [0,1] at axis, ∈ [0,2] at corners
  float kernel = exp(-r2 * 2.5);
  if (kernel < 0.005) discard;

  int idx = int(vPigmentID + 0.5);
  vec3 K = uAbsorption[idx];
  float w = vMass * kernel;
  gl_FragColor = vec4(K * w, w);
}
`;

/**
 * Display shader for the deposition buffer.
 *
 * Reads (absR, absG, absB, thickness) and computes:
 *   - mass-weighted mean absorption per channel: K = abs / T
 *   - reflectance: R = exp(-K * T * ABSORB_SCALE)            (Beer-Lambert)
 *   - alpha: a = 1 - exp(-T * OPACITY_K)                     (thickness opacity)
 *   - sheen: Blinn-Phong gradient on the thickness channel, gated by alpha
 *   - encode linear-RGB to sRGB
 *
 * The key property: reflectance converges to pure pigment color as thickness
 * grows, instead of additive accumulation washing toward white. Thin scribbles
 * read as thin; thick blocks read as fully saturated pigment.
 */
export const depositionDisplayShader = `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform sampler2D uTexture;
uniform vec2 texelSize;
uniform float uShading;
uniform float uSheen;
uniform float uAbsorbScale;
uniform float uOpacityK;

vec3 linearToSrgb (vec3 c) {
  vec3 cutoff = step(vec3(0.0031308), c);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0/2.4)) - 0.055;
  return mix(lo, hi, cutoff);
}

void main () {
  vec4 dep = texture2D(uTexture, vUv);
  float T = max(dep.a, 1e-6);
  vec3 K = dep.rgb / T;
  vec3 R = exp(-K * T * uAbsorbScale);
  float a = 1.0 - exp(-T * uOpacityK);

  // Gradient on the thickness channel for the wet-paint sheen.
  float lT = texture2D(uTexture, vL).a;
  float rT = texture2D(uTexture, vR).a;
  float tT = texture2D(uTexture, vT).a;
  float bT = texture2D(uTexture, vB).a;
  float dx = rT - lT;
  float dy = tT - bT;
  vec3 n = normalize(vec3(dx, dy, length(texelSize)));

  vec3 l = vec3(0.0, 0.0, 1.0);
  float diffuse = clamp(dot(n, l) + 0.7, 0.7, 1.0);
  float shaded = mix(1.0, diffuse, uShading);
  vec3 col = R * shaded;

  // Blinn-Phong specular, gated by alpha (only painted pixels reflect).
  vec3 lightDir = normalize(vec3(0.4, -0.4, 1.0));
  vec3 viewDir  = vec3(0.0, 0.0, 1.0);
  vec3 hVec     = normalize(lightDir + viewDir);
  float spec    = pow(max(dot(n, hVec), 0.0), 60.0);
  col += vec3(spec) * uSheen * a;

  gl_FragColor = vec4(linearToSrgb(col), a);
}
`;
