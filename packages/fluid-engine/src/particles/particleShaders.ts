/*
 * GLSL shaders for the GPU pigment-particle system.
 *
 * GLSL ES 1.00 throughout (matches the rest of the engine). WebGL2 contexts
 * still support `texture2D` and `attribute` syntax — we don't escalate to
 * #version 300 es because the existing velocity solver doesn't, and mixing
 * versions in one engine adds risk. `texelFetch` is intentionally avoided
 * (some expo-gl iOS builds drop it in vertex stages); UVs are computed by
 * hand from the slot index.
 *
 * Shader set:
 *   - particleVertexShader        full-screen quad used by advect A/B passes
 *   - particleAdvectAShader       RK2 position integration (stateA = pos,age,id)
 *   - particleAdvectBShader       mass decay + velocity snapshot (stateB)
 *   - particleDepositVertexShader per-particle POINT vertex; reads state by slot
 *   - particleDepositFragmentShader writes (K*w, w) additively at the sprite
 *   - depositionDisplayShader     Beer-Lambert resolve (R = exp(-K*scale))
 *
 * State texture layout (RGBA16F):
 *   stateA: (pos.x, pos.y, age, pigmentID)
 *   stateB: (vel.x, vel.y, mass, slot_seed)
 *
 * Position is in [0,1] (normalized texture coords); velocity uniform is in
 * pixels-per-second to match the existing advection shader's convention.
 */

export const particleVertexShader = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;
void main () {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/**
 * Advect stateA: integrate position via RK2 sample of velocity field, bump age.
 * Position clamps to [0,1] — particles don't die at borders; pressure projection
 * pushes them back inward (matches the original dye-clamp behavior).
 *
 * uVelocityGain scales how strongly particles follow velocity. 1.0 = full
 * coupling (matches the dye engine); 0.15 (default) = barely-perceptible drift
 * so paint stays roughly where placed even during a fast stroke.
 */
export const particleAdvectAShader = `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uStateA;
uniform sampler2D uVelocity;
uniform vec2 uVelocityTexelSize;
uniform float uDt;
uniform float uVelocityGain;
void main () {
  vec4 a = texture2D(uStateA, vUv);
  vec2 pos = a.xy;
  vec2 v0 = texture2D(uVelocity, pos).xy * uVelocityGain;
  vec2 mid = pos + 0.5 * uDt * v0 * uVelocityTexelSize;
  vec2 v1 = texture2D(uVelocity, clamp(mid, 0.0, 1.0)).xy * uVelocityGain;
  vec2 newPos = clamp(pos + uDt * v1 * uVelocityTexelSize, 0.0, 1.0);
  gl_FragColor = vec4(newPos, a.z + uDt, a.w);
}
`;

/**
 * Advect stateB: snapshot latest sampled velocity (kept for sheen/diagnostics
 * and any future work that needs per-particle velocity); decay mass
 * exponentially so the per-frame deposit is bounded over the particle's
 * lifetime. slot_seed passes through unchanged.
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
  vec2 newVel = texture2D(uVelocity, a.xy).xy;
  float newMass = b.z * exp(-uMassDecay * uDt);
  gl_FragColor = vec4(newVel, newMass, b.w);
}
`;

/**
 * Vertex shader for the deposit pass. Drawn as POINTS with aSlot in [0..N-1].
 * Reads state textures by computing the slot's UV from uStateDim (= sqrt(N)).
 *
 * gl_PointSize is clamped to [1, 64] — some mobile GPUs cap point sprites at
 * 64 silently. Visually-bigger deposits should be expressed as multiple
 * overlapping half-size particles, not raised here.
 *
 * Particles with mass below uDeadThreshold are pushed off-screen via
 * gl_Position.w=0 so the rasterizer culls them for free.
 */
export const particleDepositVertexShader = `
precision highp float;
precision highp sampler2D;
attribute float aSlot;
uniform sampler2D uStateA;
uniform sampler2D uStateB;
uniform float uStateDim;
uniform float uSpritePx;
uniform float uDeadThreshold;
varying float vPigmentID;
varying float vMass;
void main () {
  float row = floor(aSlot / uStateDim);
  float col = aSlot - row * uStateDim;
  vec2 stateUv = vec2((col + 0.5) / uStateDim, (row + 0.5) / uStateDim);
  vec4 a = texture2D(uStateA, stateUv);
  vec4 b = texture2D(uStateB, stateUv);
  vPigmentID = a.w;
  vMass = b.z;
  if (b.z < uDeadThreshold) {
    gl_Position = vec4(0.0, 0.0, 0.0, 0.0);
    gl_PointSize = 0.0;
    return;
  }
  gl_Position = vec4(a.xy * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = clamp(uSpritePx * sqrt(b.z), 1.0, 64.0);
}
`;

/**
 * Deposit fragment: each sprite pixel writes (K*w, w) where K is the pigment
 * absorption coefficient (looked up from a 1D LUT texture by pigmentID) and
 * w = mass * kernel. Drawn with gl.blendFunc(ONE, ONE) so the persistent
 * paint canvas additively accumulates Σ K_i*w_i in RGB and Σ w_i in alpha.
 *
 * Absorption lives in a LUT texture (rather than a `uniform vec3[64]` array)
 * because GLSL ES 1.00 fragment shaders forbid dynamic indexing of non-sampler
 * uniform arrays — some WebGL2 drivers refuse to compile the array form.
 * Texture sampling with a computed UV is unambiguous and portable.
 *
 * Soft Gaussian kernel (exp(-r²·0.5)) — wider than the natural sprite radius,
 * so adjacent particles' tails overlap and bridge into a continuous field.
 */
export const particleDepositFragmentShader = `
precision highp float;
precision highp sampler2D;
uniform sampler2D uAbsorptionLUT;
varying float vPigmentID;
varying float vMass;
void main () {
  vec2 c = gl_PointCoord - vec2(0.5);
  float r2 = dot(c, c) * 4.0;
  float kernel = exp(-r2 * 0.5);
  if (kernel < 0.01) discard;
  float u = (vPigmentID + 0.5) / 64.0;
  vec3 K = texture2D(uAbsorptionLUT, vec2(u, 0.5)).rgb;
  float w = vMass * kernel;
  gl_FragColor = vec4(K * w, w);
}
`;

/**
 * Recipe-pull pass: nudge painted pixels' K_avg toward `uTargetK` by a small
 * fraction — but ONLY where the knife is actively pushing. Used during knife
 * smear so the visible canvas trends toward the analytical SubtractiveMixer
 * truth color exactly where the blade is, while regions outside the touch
 * zone stay untouched. The brush stays a pure-pigment deposit (no pull
 * applied), so adding paint never lies — only the moving knife mixes.
 *
 * Gate: the pull is scaled by a smoothstep on local velocity magnitude.
 * Below ~5 (essentially still), no pull at all. Above ~50 (active knife
 * motion), full pull. Linear ramp between. This automatically follows the
 * knife's influence zone (same velocity field the canvas advection uses),
 * so there's no need to track stroke position separately.
 *
 * Math: paint canvas stores (K*T, T). Lerping K toward targetK by `pull`
 * means new K = mix(K, targetK, pull). Per-channel:
 *   new_dep.rgb = mix(dep.rgb, targetK * dep.a, pull * localGate)
 *   new_dep.a   = dep.a   (thickness preserved exactly)
 */
export const recipePullShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform sampler2D uVelocity;
uniform vec3 uTargetK;
uniform float uPullStrength;
void main () {
  vec4 src = texture2D(uSource, vUv);
  if (src.a < 1e-4) {
    gl_FragColor = src;
    return;
  }
  vec2 v = texture2D(uVelocity, vUv).xy;
  float speed = length(v);
  float localGate = smoothstep(5.0, 50.0, speed);
  float pull = uPullStrength * localGate;
  vec3 targetKT = uTargetK * src.a;
  gl_FragColor = vec4(mix(src.rgb, targetKT, pull), src.a);
}
`;

/**
 * Knife-mix pass: per-pixel local subtractive blend of paint that's currently
 * under the moving knife.
 *
 * Why this exists (and why diffusion was the wrong primitive):
 *   - A neighbor-diffusion shader operating on linear RGB would average colors
 *     additively (yellow + blue → gray, not green) and would run at rest,
 *     homogenizing paint that isn't being touched. Neither matches real paint.
 *   - This shader instead samples the (K*T, T) paint canvas — the chemically
 *     correct subtractive format — and computes a **mass-weighted K-average**
 *     across an 8-tap disc around each pixel. That's the same family of math
 *     as @afa/color-engine's SubtractiveMixer.
 *   - The pass is gated by local velocity magnitude (same smoothstep as
 *     recipe-pull), so only pixels actually under the moving knife mix. Paint
 *     at rest stays separate.
 *   - Per-pixel value noise modulates the lerp rate so the mix emerges as
 *     STREAKS, not uniform homogenization — matches the "mixing happens in
 *     stages" feel of a real palette knife.
 *
 * Composes with the other passes:
 *   - Advection (existing): the knife drags paint into new neighborhoods.
 *   - Knife-mix (this pass): under the knife, the newly-adjacent pixels mix
 *     subtractively toward their local mass-weighted average, in streaks.
 *   - Recipe-pull (existing): after knife-mix, the now-locally-mixed canvas
 *     gently drifts toward the analytical truth K for the full recipe.
 *
 * Math: canvas stores (K*T, T). Mass-weighted K across an N-tap neighborhood
 *   is sum(K_i * T_i) / sum(T_i) = sum(dep_i.rgb) / sum(dep_i.a). To lerp the
 *   pixel's K toward that average by `rate`, we lerp dep.rgb toward
 *   `localK * dep.a` and leave dep.a (thickness) untouched.
 */
export const knifeMixShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform sampler2D uVelocity;
uniform float uRate;
uniform float uStreak;
uniform float uLength;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main () {
  vec4 c = texture2D(uSource, vUv);
  if (c.a < 1e-4) {
    gl_FragColor = c;
    return;
  }
  vec2 v = texture2D(uVelocity, vUv).xy;
  float speed = length(v);
  float localGate = smoothstep(5.0, 50.0, speed);
  if (localGate < 1e-3) {
    gl_FragColor = c;
    return;
  }

  // Anisotropic kernel: sample along the line PERPENDICULAR to motion, which
  // is the orientation of a real palette knife's edge. Mixing happens across
  // the edge (left↔right of the blade), NOT in front of or behind it — so
  // strokes look streaky and directional instead of diffusive.
  //
  // dir   = motion direction (unit)
  // edge  = perpendicular to motion (the knife edge orientation)
  vec2 dir = v / speed;
  vec2 edge = vec2(-dir.y, dir.x);

  // 8 samples along the edge, spaced evenly across uLength UV units total.
  // Symmetric around the current pixel: offsets -3.5..+3.5 of (uLength/8).
  // Skip pixel 0 (that's the source) — it's already in sumKT/sumT.
  float step = uLength / 8.0;
  vec3 sumKT = c.rgb;
  float sumT = c.a;

  vec4 s0 = texture2D(uSource, vUv + edge * ( 3.5 * step));
  vec4 s1 = texture2D(uSource, vUv + edge * ( 2.5 * step));
  vec4 s2 = texture2D(uSource, vUv + edge * ( 1.5 * step));
  vec4 s3 = texture2D(uSource, vUv + edge * ( 0.5 * step));
  vec4 s4 = texture2D(uSource, vUv + edge * (-0.5 * step));
  vec4 s5 = texture2D(uSource, vUv + edge * (-1.5 * step));
  vec4 s6 = texture2D(uSource, vUv + edge * (-2.5 * step));
  vec4 s7 = texture2D(uSource, vUv + edge * (-3.5 * step));

  sumKT += s0.rgb + s1.rgb + s2.rgb + s3.rgb + s4.rgb + s5.rgb + s6.rgb + s7.rgb;
  sumT  += s0.a   + s1.a   + s2.a   + s3.a   + s4.a   + s5.a   + s6.a   + s7.a;

  vec3 localK = sumKT / max(sumT, 1e-4);
  vec3 targetKT = localK * c.a;

  // Per-pixel deterministic noise → streak pattern. Streak amplitude controls
  // how much the rate varies from pixel to pixel. At uStreak=0 the mix is
  // uniform; at uStreak=1 some pixels barely mix while others mix at full rate.
  float n = hash21(vUv * 137.0);
  float rateMod = mix(1.0 - uStreak, 1.0, n);
  float rate = uRate * rateMod * localGate;

  gl_FragColor = vec4(mix(c.rgb, targetKT, rate), c.a);
}
`;

/**
 * Saturate pass for the persistent paint canvas.
 *
 * The canvas accumulates additively in RGBA16F (max ≈ 65504). With
 * MASS_DECAY=0 (the conservation-of-mass default), a long dwell at one spot
 * can drive `dep.a` past 65504, overflowing to +Inf. Subsequent display
 * resolves compute `K = dep.rgb / dep.a` which becomes NaN/Inf and the
 * resolved color reads as cream / yellow noise. This pass runs every frame
 * after particle deposit: where `dep.a` exceeds `uMaxAlpha`, scale both
 * `dep.rgb` and `dep.a` down by the same factor so `K_avg = dep.rgb / dep.a`
 * is preserved (color identity intact) and the canvas stays representable.
 *
 * Conservation of mass is preserved as the user means it — paint added IS
 * paint kept — for any reasonable saturation level. The cap only kicks in
 * once a pixel is fully opaque, where additional paint adds no visual signal
 * anyway (Beer-Lambert resolve saturates).
 */
export const saturatePaintShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform float uMaxAlpha;
void main () {
  vec4 src = texture2D(uSource, vUv);
  if (src.a <= uMaxAlpha) {
    gl_FragColor = src;
    return;
  }
  float scale = uMaxAlpha / src.a;
  gl_FragColor = vec4(src.rgb * scale, uMaxAlpha);
}
`;

/**
 * Homogenize pass for the persistent paint canvas.
 *
 * Called after "fully mix" to snap every painted pixel's accumulated
 * `(K * w, w)` to `(targetK * w, w)`. Beer-Lambert resolve then produces the
 * analytical truth color uniformly across the painted region. Pixels that
 * haven't been painted (alpha ≈ 0) are passed through untouched so background
 * stays clean. Thickness `w` is preserved so the visual mass / opacity of the
 * deposit doesn't change — only the color it resolves to.
 */
export const homogenizePaintShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform vec3 uTargetK;
void main () {
  vec4 src = texture2D(uSource, vUv);
  if (src.a < 1e-4) {
    gl_FragColor = vec4(0.0);
    return;
  }
  gl_FragColor = vec4(uTargetK * src.a, src.a);
}
`;

/**
 * Display pass for the persistent paint canvas.
 *
 * Reads (absR, absG, absB, thickness) and computes:
 *   - K_avg = dep.rgb / dep.a (mass-weighted mean absorption per channel)
 *   - reflectance R = exp(-K_avg * ABSORB_SCALE) — Beer-Lambert, thickness-
 *     independent so the same pigment reads as the same color regardless of
 *     how thick the deposit is; subtractive mixing falls out for free since
 *     K_avg is the per-channel weighted average across pigments
 *   - alpha = 1 - exp(-T * OPACITY_K) — thickness-driven opacity, saturates
 *   - sheen = Blinn-Phong on the thickness gradient, gated by alpha so the
 *     bare-canvas regions stay matte
 *
 * Hard-discards (alpha=0) below a small threshold to avoid the premultiplied-
 * compositing halo where T=ε would yield R≈1 with α≈0.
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
// Amplitude of multi-scale value noise added to the surface heightfield.
// Scales by local thickness so thin films stay smooth and dense piles get
// mountainous palette-knife texture. 0 = pure sqrt height; ~0.5 = strong
// peaks-and-valleys. See HEIGHT_NOISE in config.
uniform float uHeightNoise;
vec3 linearToSrgb (vec3 c) {
  vec3 cutoff = step(vec3(0.0031308), c);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0/2.4)) - 0.055;
  return mix(lo, hi, cutoff);
}
// Stable hash-based value noise. Same UV → same value across frames so the
// surface texture doesn't shimmer. Two scales summed for natural variation.
float hash21 (vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise (vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i),                hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
// Knife-pile heightfield: sqrt(T) base + multi-scale noise whose amplitude
// grows with the base height. Edges with low T stay smooth; thick piles
// pick up significant peaks-and-valleys like real palette-knife paint.
//
// Frequencies span 5 orders so the deep middle of a blob doesn't read as a
// flat plateau — the highest octave (2000×) has ~0.5 px per cell, ensuring
// adjacent pixels in the interior always have visibly different heights.
// Low octaves form the mountain ridges; high octaves carry the per-pixel
// "tooth" that makes the surface read as palette-knife-piled paint.
float heightAt (vec2 uv, float texAlpha) {
  float base = sqrt(texAlpha);
  float n = 0.40 * vnoise(uv * 80.0)
          + 0.25 * vnoise(uv * 220.0)
          + 0.20 * vnoise(uv * 700.0)
          + 0.15 * vnoise(uv * 2000.0);
  return base + base * uHeightNoise * (n - 0.5);
}
void main () {
  vec4 dep = texture2D(uTexture, vUv);
  // Harder cut-off: discard ambiguous thin tails where K = dep.rgb/T would be
  // numerically unstable (T → 0 with tiny dep.rgb produces near-white R via
  // exp(-0)), which used to read as a white halo on edges.
  if (dep.a < 0.02) { gl_FragColor = vec4(0.0); return; }
  float T = dep.a;
  vec3 K = dep.rgb / T;
  vec3 R = exp(-K * uAbsorbScale);
  // Sharpen the alpha ramp: paint reads as fully opaque sooner, with a tight
  // transition near the discard threshold. Cuts the soft-edge "fog" without
  // changing the underlying physics — purely a display-side curve.
  float aRaw = 1.0 - exp(-T * uOpacityK);
  float a = smoothstep(0.1, 0.55, aRaw);

  // Heightfield: sqrt(T) base plus thickness-scaled value noise so the
  // surface has mountain texture in dense piles and smooth edges in thin
  // films. See heightAt() above for the math.
  float lT = heightAt(vL, texture2D(uTexture, vL).a);
  float rT = heightAt(vR, texture2D(uTexture, vR).a);
  float tT = heightAt(vT, texture2D(uTexture, vT).a);
  float bT = heightAt(vB, texture2D(uTexture, vB).a);
  vec3 n = normalize(vec3(rT - lT, tT - bT, length(texelSize)));
  // Wider diffuse clamp than the original 0.7..1.0 — gives the surface
  // shading more dynamic range so the mountain bumps in the heightfield
  // actually read as light/shadow variation. Lower bound at 0.55 means
  // valleys can go ~50% dim, peaks stay at full brightness.
  float diffuse = clamp(dot(n, vec3(0.0, 0.0, 1.0)) + 0.7, 0.55, 1.0);
  vec3 col = R * mix(1.0, diffuse, uShading);

  // Wet sheen: gate the specular highlight by the *interior-ness* of the
  // pixel so the bright additive term only fires on saturated thick paint,
  // never on the alpha ramp at edges. Same sqrt-heightfield signal as the
  // normal calc, in the same sane bounded range. Interior gate runs in
  // sqrt(T) space: gate 0 at sqrt(T) < 0.5 (T < 0.25, alpha ramp), gate 1
  // at sqrt(T) > 1.5 (T > 2.25, solid interior).
  float interior = smoothstep(0.5, 1.5, min(min(lT, rT), min(tT, bT)));
  vec3 lightDir = normalize(vec3(0.4, -0.4, 1.0));
  vec3 hVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, hVec), 0.0), 60.0);
  col += vec3(spec) * uSheen * a * interior;

  gl_FragColor = vec4(linearToSrgb(col), a);
}
`;
