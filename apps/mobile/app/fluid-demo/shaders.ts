/*
 * GLSL shaders for the fluid simulation.
 *
 * Ported from Pavel Dobryakov's WebGL-Fluid-Simulation
 *   https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
 *   Copyright (c) 2017 Pavel Dobryakov — MIT License
 *
 * Adaptations from the original:
 *   - Shipped as TypeScript template strings (not loaded from .glsl files).
 *     Metro doesn't bundle .glsl by default and we want zero bundler config.
 *   - Stripped: bloom, sunrays, dithering, checkerboard, blur, color, copy,
 *     clear shaders. Phase 1 keeps only the core fluid passes + a simplified
 *     display shader. Those will return as needed.
 *   - Display shader: shading is always on (no #ifdef), bloom/sunrays paths
 *     removed entirely. We rely on built-in shading for the "wet" look.
 *
 * Shader naming retains Dobryakov's vocabulary so future port-back is easy.
 */

export const baseVertexShader = `
precision highp float;

attribute vec2 aPosition;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform vec2 texelSize;

void main () {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const clearShader = `
precision mediump float;
precision mediump sampler2D;

varying highp vec2 vUv;
uniform sampler2D uTexture;
uniform float value;

void main () {
  gl_FragColor = value * texture2D(uTexture, vUv);
}
`;

export const splatShader = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
uniform sampler2D uTarget;
uniform float aspectRatio;
uniform vec3 color;
uniform vec2 point;
uniform float radius;
uniform float uYieldStress; // Bingham plastic: min force magnitude to move paint

void main () {
  vec2 p = vUv - point.xy;
  p.x *= aspectRatio;
  // Hard yield threshold — real Bingham plastics snap rigid → flowing.
  float forceMag = length(color.xy);
  float yield = step(uYieldStress, forceMag);
  vec3 splat = exp(-dot(p, p) / radius) * color * yield;
  vec3 base = texture2D(uTarget, vUv).xyz;
  gl_FragColor = vec4(base + splat, 1.0);
}
`;

// Paint splat: wet-on-wet mixing for the dye field. Paint covers and blends,
// it doesn't accumulate additively (which would white-out at high intensity).
//
//   uMixStrength = 1.0  →  strict layer (cover at center)
//   uMixStrength = 0.5  →  50-50 subtractive mix where new and old paint meet
//   uMixStrength → 0    →  paint barely tints
//
// The "fully painted" target is the weighted geometric mean of base and color
// in linear RGB — same family as @afa/color-engine's SubtractiveMixer.
export const paintSplatShader = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
uniform sampler2D uTarget;
uniform float aspectRatio;
uniform vec3 color;
uniform vec2 point;
uniform float radius;
uniform float uMixStrength;
uniform vec2 uStrokeDir;   // unit vector of finger motion; zero for tap
uniform float uBrushShape; // 0 = round Gaussian stamp, 1 = elongated brush/knife

// Gel-medium model. The dye texture is RGBA: rgb stores linear color, alpha
// stores paint presence. When wetness = 0 (bare canvas), new paint deposits
// pure color — no darkening from mixing against a phantom dark base. When
// wetness > 0, new paint subtractively mixes with whatever color is actually
// there. The advection shader moves alpha along with RGB, so the "is there
// paint here?" signal stays correct even as dye flows through the sim.
void main () {
  vec2 p = vUv - point.xy;
  p.x *= aspectRatio;

  // Anisotropic stamp shape via super-ellipse (Lamé curve):
  //   pow(|u|, P) + pow(|v|, P) = const
  // P=2 is an ellipse (round). P=8 approaches a rounded rectangle with
  // sharp parallel sides and rounded corners — the paintbrush / palette-knife
  // look. Combined with per-axis squashing (narrower along motion, wider
  // perpendicular) you get true brush-stroke stamps. At uBrushShape=0 or
  // tap (zero direction), P=2 collapses back to the original Gaussian.
  float dirLen = length(uStrokeDir);
  float aniso = step(0.001, dirLen) * uBrushShape;
  vec2 dir = dirLen > 0.001 ? uStrokeDir / dirLen : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float along  = dot(p, dir);
  float across = dot(p, perp);
  float halfAlong  = sqrt(radius / mix(1.0, 3.0, aniso));
  float halfAcross = sqrt(radius / mix(1.0, 0.6, aniso));
  float u = abs(along) / halfAlong;
  float v = abs(across) / halfAcross;
  float P = mix(2.0, 8.0, aniso);
  float d = pow(u, P) + pow(v, P);
  float density = exp(-d);

  vec4 baseRgba = texture2D(uTarget, vUv);
  vec3 base = baseRgba.rgb;
  float wetness = baseRgba.a;

  // Where there's no paint, treat "base" for mixing purposes AS the new color
  // (so the geometric mean collapses to color). Where there's paint, use it.
  vec3 effectiveBase = mix(color, base, wetness);
  vec3 wetMix = pow(max(effectiveBase, vec3(0.001)), vec3(1.0 - uMixStrength))
              * pow(max(color,         vec3(0.001)), vec3(uMixStrength));

  // Hue-preserving HDR cap: splat color * SPLAT_INTENSITY can exceed 1.0 per
  // channel; scale by max channel so the splat saturates to pure pigment.
  float mw = max(max(wetMix.r, wetMix.g), wetMix.b);
  wetMix = wetMix / max(mw, 1.0);

  // Separate "WHERE does this splat affect" from "WHAT does it deposit".
  // updateStrength is a sharp anti-aliased mask: outside the splat
  // (density ≈ 0), updateStrength is 0 and the pixel is preserved
  // unchanged. Inside, it's 1 and we replace with wetMix (full pigment,
  // not density-faded — no soft halo on bare canvas).
  float updateStrength = smoothstep(0.02, 0.15, density);
  vec3 resultRgb = mix(base, wetMix, updateStrength);
  float resultA = max(wetness, updateStrength);

  gl_FragColor = vec4(resultRgb, resultA);
}
`;

// Advection shader. MANUAL_FILTERING keyword is prepended in JS when the
// device doesn't support linear filtering of half-float textures.
export const advectionShader = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 texelSize;
uniform vec2 dyeTexelSize;
uniform float dt;
uniform float dissipation;
uniform float uShearThin; // Non-Newtonian: bonus drag added below "thin threshold"
                          // velocity. Caller passes uShearThin=0 for dye to
                          // avoid dissolving color.

vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
  vec2 st = uv / tsize - 0.5;
  vec2 iuv = floor(st);
  vec2 fuv = fract(st);
  vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
  vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
  vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
  vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
  return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
}

void main () {
#ifdef MANUAL_FILTERING
  vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
  vec4 result = bilerp(uSource, coord, dyeTexelSize);
#else
  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
  vec4 result = texture2D(uSource, coord);
#endif
  // Shear-thinning: full bonus drag below speed=200, fades to 0 above. Lets
  // you feel slow strokes "stick" while fast ones flow freely.
  float speed = length(texture2D(uVelocity, vUv).xy);
  float dragBoost = uShearThin * (1.0 - smoothstep(0.0, 200.0, speed));
  float decay = 1.0 + (dissipation + dragBoost) * dt;
  gl_FragColor = result / decay;
}
`;

export const divergenceShader = `
precision mediump float;
precision mediump sampler2D;

varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uVelocity;

void main () {
  float L = texture2D(uVelocity, vL).x;
  float R = texture2D(uVelocity, vR).x;
  float T = texture2D(uVelocity, vT).y;
  float B = texture2D(uVelocity, vB).y;

  vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.0) { L = -C.x; }
  if (vR.x > 1.0) { R = -C.x; }
  if (vT.y > 1.0) { T = -C.y; }
  if (vB.y < 0.0) { B = -C.y; }

  float div = 0.5 * (R - L + T - B);
  gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
}
`;

export const curlShader = `
precision mediump float;
precision mediump sampler2D;

varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uVelocity;

void main () {
  float L = texture2D(uVelocity, vL).y;
  float R = texture2D(uVelocity, vR).y;
  float T = texture2D(uVelocity, vT).x;
  float B = texture2D(uVelocity, vB).x;
  float vorticity = R - L - T + B;
  gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
}
`;

export const vorticityShader = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float curl;
uniform float dt;

void main () {
  float L = texture2D(uCurl, vL).x;
  float R = texture2D(uCurl, vR).x;
  float T = texture2D(uCurl, vT).x;
  float B = texture2D(uCurl, vB).x;
  float C = texture2D(uCurl, vUv).x;

  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;

  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity += force * dt;
  velocity = min(max(velocity, -1000.0), 1000.0);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}
`;

export const pressureShader = `
precision mediump float;
precision mediump sampler2D;

varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;

void main () {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  float divergence = texture2D(uDivergence, vUv).x;
  float pressure = (L + R + B + T - divergence) * 0.25;
  gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
}
`;

export const gradientSubtractShader = `
precision mediump float;
precision mediump sampler2D;

varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D uPressure;
uniform sampler2D uVelocity;

void main () {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  vec2 velocity = texture2D(uVelocity, vUv).xy;
  velocity.xy -= vec2(R - L, T - B);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}
`;

// Display shader. Reads dye field (stored in linear RGB), applies the wet-look
// shading derived from dye density gradients, then encodes to sRGB so the
// painted color matches the swatch hex. Alpha uses smoothstep so dark paints
// (raw umber, phthalo green) read as opaque, not transparent.
//
//   uShading = 0 → flat paint (no diffuse highlight)
//   uShading = 1 → full wet-paint sunlight
export const displayShader = `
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
uniform float uClarity; // 0 = soft alpha edges, 1 = crisp smoothstep edges
uniform float uSheen;   // wet-paint specular highlight intensity (0 = matte)

vec3 linearToSrgb (vec3 c) {
  vec3 cutoff = step(vec3(0.0031308), c);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0/2.4)) - 0.055;
  return mix(lo, hi, cutoff);
}

void main () {
  vec4 dye = texture2D(uTexture, vUv);
  vec3 c = dye.rgb;

  vec3 lc = texture2D(uTexture, vL).rgb;
  vec3 rc = texture2D(uTexture, vR).rgb;
  vec3 tc = texture2D(uTexture, vT).rgb;
  vec3 bc = texture2D(uTexture, vB).rgb;

  float dx = length(rc) - length(lc);
  float dy = length(tc) - length(bc);

  vec3 n = normalize(vec3(dx, dy, length(texelSize)));
  vec3 l = vec3(0.0, 0.0, 1.0);

  float diffuse = clamp(dot(n, l) + 0.7, 0.7, 1.0);
  float shaded = mix(1.0, diffuse, uShading);
  c *= shaded;

  // Wet-paint specular sheen. Blinn-Phong with a diagonal studio light and
  // tight shininess so highlights catch on the contours of blobs. Gated by
  // dye.a so only painted pixels reflect.
  vec3 lightDir = normalize(vec3(0.4, -0.4, 1.0));
  vec3 viewDir  = vec3(0.0, 0.0, 1.0);
  vec3 hVec     = normalize(lightDir + viewDir);
  float spec    = pow(max(dot(n, hVec), 0.0), 60.0);
  c += vec3(spec) * uSheen * dye.a;

  // Alpha: dye's alpha channel. uClarity remaps via smoothstep for crisp
  // anti-aliased edges (vs. raw soft Gaussian/advected alpha).
  float rawA = dye.a;
  float sharpA = smoothstep(0.3, 0.7, rawA);
  float a = mix(rawA, sharpA, uClarity);
  gl_FragColor = vec4(linearToSrgb(c), a);
}
`;
