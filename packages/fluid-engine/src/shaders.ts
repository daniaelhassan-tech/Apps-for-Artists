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

// Velocity splat. Shape and gating depend on the tool:
//
//   uKnifeMode = 0 (brush): circular Gaussian, no gate. Velocity injected
//     everywhere within radius (the brush carries paint into bare canvas).
//   uKnifeMode = 1 (knife): anisotropic super-ellipse (narrow along motion,
//     wider perpendicular, rounded-rect P=8) AND gated by dye alpha at the
//     affected pixel. The knife only pushes paint where paint exists — it
//     can't shove bare canvas around, and its "blade" is a straight edge
//     pulling perpendicular to motion (not a round bubble).
export const splatShader = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
uniform sampler2D uTarget;
uniform sampler2D uDye;        // for knife gating
uniform float aspectRatio;
uniform vec3 color;
uniform vec2 point;
uniform float radius;
uniform float uYieldStress;
uniform float uKnifeMode;      // 0 = brush, 1 = knife
uniform vec2 uStrokeDir;       // unit vector of motion; zero for tap

void main () {
  vec2 p = vUv - point.xy;
  p.x *= aspectRatio;

  // Shape: brush = round Gaussian, knife = anisotropic super-ellipse when
  // moving (collapses to circular for taps even in knife mode).
  float dirLen = length(uStrokeDir);
  float aniso = step(0.001, dirLen) * uKnifeMode;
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

  // Bingham yield threshold.
  float forceMag = length(color.xy);
  float yield = step(uYieldStress, forceMag);

  // Knife gate: only push paint where paint exists. Brush gate = 1.
  float dyeAlphaHere = texture2D(uDye, vUv).a;
  float gate = mix(1.0, step(0.1, dyeAlphaHere), uKnifeMode);

  vec3 splat = density * color * yield * gate;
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

  // Per-channel clamp to [0, 1]. Previously this divided by max channel to
  // preserve hue ratios, but that desaturated the whole pixel when only one
  // channel went over 1.0 — a hidden side-effect if SPLAT_INTENSITY is ever
  // raised above 1.0. For uMixStrength in [0,1] with inputs in [0,1] this is
  // a no-op (geometric mean stays ≤ 1); it's only defensive for future tuning.
  wetMix = clamp(wetMix, vec3(0.0), vec3(1.0));

  // Spatial mask: smooth anti-aliased disc, used for the alpha edge.
  float spatialMask = smoothstep(0.02, 0.15, density);
  // Binary RGB gate: only modify RGB where the splat actually hits.
  // Outside the splat, RGB is preserved untouched. Inside, RGB is fully
  // written at perFrameRate (NOT scaled by spatialMask) so the dye buffer
  // stores UNPREMULTIPLIED color across the splat area.
  //
  // Why this matters: the display shader premultiplies at output (rgb * a).
  // If the splat also stored premultiplied RGB (by mixing with spatialMask
  // in the rgb channel), we'd end up with rgb * a * spatialMask — a double
  // multiplication that produced a visible "black band" of dimmer paint at
  // the alpha-feather edge. With unpremultiplied storage, advection,
  // diffusion, and display all agree on the format.
  float rgbGate = step(0.01, spatialMask);

  // Per-frame mixing rate. On bare canvas (wetness=0) new pigment deposits
  // at full strength. On already-painted pixels (wetness=1) the rate is
  // capped so repeated splats asymptote to wetMix rather than compounding
  // toward pure color (the "top color pushes over" bug from B1).
  float wetRate = 0.06;
  float perFrameRate = mix(1.0, wetRate, wetness);
  vec3 resultRgb = mix(base, wetMix, perFrameRate * rgbGate);
  // Alpha (paint presence) ramps to 1 inside the splat with the smooth
  // spatialMask edge — independent of the RGB mixing rate.
  float resultA = max(wetness, spatialMask);

  gl_FragColor = vec4(resultRgb, resultA);
}
`;

// Dye diffusion. RGB-only alpha-weighted heat step.
//
// Adjacent painted colors homogenize chemically — each painted pixel's
// RGB diffuses toward the alpha-weighted neighbor mean, so two colors
// stirred together gradually blend toward a single mixed color.
//
// Bare-canvas neighbors contribute zero to the weighted RGB average so
// painted edges don't darken against the (0,0,0) backdrop.
//
// Alpha is never modified. Paint presence cannot grow or shrink via
// diffusion — the canvas is static, and paint only enters new territory
// via real velocity-driven advection. ~0.04 per frame at 60fps gives a
// stirred region a ~0.5-1s timescale to homogenize.
export const diffusionShader = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform sampler2D uSource;
uniform float uRate; // 0 = no diffusion, ~0.04 = visible-but-gentle

void main () {
  vec4 c = texture2D(uSource, vUv);
  vec4 l = texture2D(uSource, vL);
  vec4 r = texture2D(uSource, vR);
  vec4 t = texture2D(uSource, vT);
  vec4 b = texture2D(uSource, vB);
  float totalW = l.a + r.a + t.a + b.a;
  vec3 weightedRgb = l.rgb * l.a + r.rgb * r.a + t.rgb * t.a + b.rgb * b.a;
  vec3 neighborRgb = totalW > 0.001 ? weightedRgb / totalW : c.rgb;
  vec3 resultRgb = mix(c.rgb, neighborRgb, uRate * c.a);
  gl_FragColor = vec4(resultRgb, c.a);
}
`;

// Advection shader. Used for both velocity and dye fields. Two key features:
//
//   - Alpha-weighted bilinear sampling on the source. Bare-canvas taps
//     contribute zero to transported RGB so "bare = absence" instead of
//     "bare = black paint." For velocity (RG textures with implicit alpha=1)
//     this behaves identically to a standard bilerp.
//
//   - Sticky alpha mode (uStickyAlpha=1 for dye, 0 for velocity). With
//     sticky mode on, the destination's new alpha is max(current, advected)
//     so paint covers canvas and the trailing edge of a stroke isn't erased
//     by bare canvas advecting in. RGB blends weighted by alpha contributions
//     so paint flowing into other paint still mixes colors during transport.
//     Velocity uses standard semi-Lagrangian advection (uStickyAlpha=0).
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
uniform float uShearThin;
uniform float uStickyAlpha; // 0 = standard advection (velocity), 1 = sticky (dye)
// Alpha-weighted thickness drag. When > 0, the source's local alpha (thickness)
// contributes additional drag — thicker piles of paint resist movement,
// approximating viscous-body / Bingham-plastic feel without a full SPH solve.
uniform float uThicknessDrag;

// 0 (default): drag contributes to the decay divisor, dampening the value
//   itself. Correct for velocity advection (we want to dampen velocity).
// 1: drag instead reduces the effective dt used for backward sampling — the
//   advected value is the same magnitude, just moved less. Correct for paint
//   canvas advection (we want sticky paint, NOT disappearing paint).
uniform float uDragAttenuatesDt;

vec4 bilerpAW (sampler2D sam, vec2 uv, vec2 tsize) {
  vec2 st = uv / tsize - 0.5;
  vec2 iuv = floor(st);
  vec2 fuv = fract(st);
  vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
  vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
  vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
  vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
  float wa = (1.0 - fuv.x) * (1.0 - fuv.y);
  float wb = fuv.x         * (1.0 - fuv.y);
  float wc = (1.0 - fuv.x) * fuv.y;
  float wd = fuv.x         * fuv.y;
  float ea = wa * a.a, eb = wb * b.a, ec = wc * c.a, ed = wd * d.a;
  float totalA = ea + eb + ec + ed;
  vec3 rgb = totalA > 0.001
    ? (a.rgb * ea + b.rgb * eb + c.rgb * ec + d.rgb * ed) / totalA
    : vec3(0.0);
  float alpha = wa * a.a + wb * b.a + wc * c.a + wd * d.a;
  return vec4(rgb, alpha);
}

void main () {
  vec2 velocityHere = texture2D(uVelocity, vUv).xy;

  // Drag terms. Shear-thinning: extra resistance at low local velocity. Thickness
  // drag: extra resistance where the texture's local alpha (paint thickness) is
  // high. For velocity self-advection the source has no meaningful alpha so the
  // thickness term needs to read the *destination* (paint canvas) — but we don't
  // have that here. We instead pass thickness via a separate uniform from the
  // application when relevant; for now thickness drag reads from the destination
  // of the source texture itself.
  float speed = length(velocityHere);
  float dragBoost = uShearThin * (1.0 - smoothstep(0.0, 200.0, speed));
  float thicknessHere = clamp(texture2D(uSource, vUv).a, 0.0, 4.0);
  float thicknessBoost = uThicknessDrag * thicknessHere;

  // When uDragAttenuatesDt=1 (paint canvas advection), drag reduces the effective
  // travel distance — paint moves less in thick / slow regions but isn't erased.
  // When 0 (velocity self-advection), dt is unchanged and drag contributes to the
  // decay divisor below, which dampens the velocity magnitude.
  float effDt = dt / (1.0 + uDragAttenuatesDt * (dragBoost + thicknessBoost));

  vec2 coord = vUv - effDt * velocityHere * texelSize;
  vec4 advected = bilerpAW(uSource, coord, dyeTexelSize);

  // Sticky path (uStickyAlpha=1): paint covers canvas, canvas never displaces
  // paint. Alpha = max(current, advected); RGB = alpha-weighted blend.
  vec4 current = texture2D(uSource, vUv);
  float stickyA = max(current.a, advected.a);
  float totalW = current.a + advected.a;
  vec3 stickyRgb = totalW > 0.001
    ? (current.rgb * current.a + advected.rgb * advected.a) / totalW
    : vec3(0.0);
  vec4 result = mix(advected, vec4(stickyRgb, stickyA), uStickyAlpha);

  // Decay applies dissipation always, plus shear-thin / thickness drag only
  // when uDragAttenuatesDt=0 (velocity). When the drag is attenuating dt
  // instead, the decay term excludes those contributions to preserve paint
  // mass during knife smear.
  float decayFromDrag = (1.0 - uDragAttenuatesDt) * (dragBoost + thicknessBoost);
  float decay = 1.0 + (dissipation + decayFromDrag) * dt;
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

  // Two fake-normal sources, each used for what it's good at:
  //   ALPHA gradient → diffuse rim shading. Alpha is uniform (≈1) inside the
  //     painted body and drops to 0 at the outer boundary, so this only
  //     darkens where paint meets bare canvas — NOT every internal RGB color
  //     transition. (Using RGB gradients for shading produced "dark rivers"
  //     through stirred paint wherever two colors met inside the body.)
  //   RGB gradient → specular highlights. Internal color swirls still catch
  //     glossy shine on their contours, preserving the wet-look depth.
  float la = texture2D(uTexture, vL).a;
  float ra = texture2D(uTexture, vR).a;
  float ta = texture2D(uTexture, vT).a;
  float ba = texture2D(uTexture, vB).a;
  vec3 nAlpha = normalize(vec3(ra - la, ta - ba, length(texelSize)));

  vec3 lc = texture2D(uTexture, vL).rgb;
  vec3 rc = texture2D(uTexture, vR).rgb;
  vec3 tc = texture2D(uTexture, vT).rgb;
  vec3 bc = texture2D(uTexture, vB).rgb;
  vec3 nRgb = normalize(vec3(length(rc) - length(lc), length(tc) - length(bc), length(texelSize)));

  vec3 l = vec3(0.0, 0.0, 1.0);
  float diffuse = clamp(dot(nAlpha, l) + 0.7, 0.7, 1.0);
  float shaded = mix(1.0, diffuse, uShading);
  c *= shaded;

  // Wet-paint specular sheen. Blinn-Phong with a diagonal studio light and
  // tight shininess so highlights catch on the contours of blobs. Gated by
  // a tight smoothstep on dye.a so sheen only fires inside the solid paint
  // body — at the fractional-alpha AA edge band, sheen is suppressed. (Using
  // raw dye.a previously added white light proportionally across the entire
  // edge band, producing a visible "white halo" where paint feathered into
  // bare canvas.)
  vec3 lightDir = normalize(vec3(0.4, -0.4, 1.0));
  vec3 viewDir  = vec3(0.0, 0.0, 1.0);
  vec3 hVec     = normalize(lightDir + viewDir);
  float spec    = pow(max(dot(nRgb, hVec), 0.0), 60.0);
  float specGate = smoothstep(0.7, 0.95, dye.a);
  c += vec3(spec) * uSheen * specGate;

  // Tight alpha-edge window (0.45..0.55) so the AA band is narrow.
  float rawA = dye.a;
  float sharpA = smoothstep(0.45, 0.55, rawA);
  float a = mix(rawA, sharpA, uClarity);
  // The GLView canvas uses premultipliedAlpha=true (default), so the browser
  // composites stored (rgb, a) over the page bg as final = rgb + (1-a)*bg.
  // The alpha-weighted advection writes paint-color RGB into bare-adjacent
  // pixels (alpha→0, rgb→paint) to keep transported colors from darkening.
  // We MUST premultiply rgb by a here, otherwise those bare-alpha pixels
  // with paint-color RGB get added on top of the page bg, producing a pale
  // halo of dye color bleeding into the background.
  gl_FragColor = vec4(linearToSrgb(c) * a, a);
}
`;
