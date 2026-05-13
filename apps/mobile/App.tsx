import {
  hexToLab,
  labToHex,
  nameForHex,
  pickRandomAchievableTarget,
  SubtractiveMixer,
  suggestHint,
  type MixInput,
  type RandomTarget,
} from '@afa/color-engine';
import { COLOR_TIPS, requirePigment, type Pigment } from '@afa/paint-data';
import {
  Canvas,
  Circle,
  Group,
  ImageShader,
  Path,
  RadialGradient,
  Rect,
  RoundedRect,
  Shader,
  Shadow,
  Skia,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FluidDemo } from './app/fluid-demo';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

// ---- sizing constants ----

const DOLLOP_RADIUS = 18;
const DOLLOP_CANVAS = (DOLLOP_RADIUS + 6) * 2;

const STROKE_VIEWBOX_W = 1200;
const STROKE_VIEWBOX_H = 220;
// Display height of the target-card swoosh canvas. Was 116; bumped to 174
// for the stacked swatch, then +50 to 224 to make room for the embedded
// action-pill row at the bottom AND leave the target + swatch unclipped.
const STROKE_HEIGHT_PT = 224;

const MIX_SQUARE = 180;

const TOOL_CANVAS_W = 200;
const TOOL_CANVAS_H = 34;

const THUMB_HOLE_R = 16;

// Riding-knife blade — pointed leaf shape pointing UP (tip at y=-32, base
// at y=+14). Drawn procedurally so we can show just the blade, no handle.
// Slight asymmetry so it reads as a tool not a geometric shape.
const KNIFE_BLADE_PATH =
  'M 0 -32 ' + 'C 9 -16 11 -3 7 7 ' + 'C 4 13 -3 13 -6 7 ' + 'C -10 -3 -8 -16 0 -32 ' + 'Z';
const KNIFE_BLADE_FILL = '#B6BAC2';
const KNIFE_BLADE_EDGE = '#5C6068';

// Each row is yellow → green → blue → red. The COOL row uses each color
// family's cooler (further from yellow) pigment; the WARM row uses each
// family's warmer (closer to yellow) pigment. Per justpaint.org color theory.
const COOL_IDS: ReadonlyArray<string> = ['PY175', 'PG7', 'PB15:3', 'PR122'];
const WARM_IDS: ReadonlyArray<string> = ['PY154', 'PG36', 'PB15:0', 'PR112'];
const NEUTRAL_IDS: ReadonlyArray<string> = ['PBr7', 'PW6:1', 'PBk7', 'PW6'];

// ---- color utilities ----

function lightenHex(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  const lerp = (v: number) => Math.round(v + (255 - v) * amount);
  return `#${[lerp(r), lerp(g), lerp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function darkenHex(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  const lerp = (v: number) => Math.round(v * (1 - amount));
  return `#${[lerp(r), lerp(g), lerp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

// ---- textured canvas (replaces grid-based weave) ----

/**
 * Deterministic seeded RNG so the texture doesn't shimmer between renders.
 * Mulberry32 — small, fast, no dependencies.
 */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Almost-white primed canvas with hundreds of small organic fiber strokes
 * at varied angles to suggest canvas/paper grain. Replaces the prior
 * regular grid which read as too engineered. Same texture for every
 * surface (target swoosh, mix square) — material consistency.
 */
function TexturedCanvas({
  width,
  height,
  seed = 42,
}: {
  width: number;
  height: number;
  seed?: number;
}) {
  const fibers = useMemo(() => {
    const rng = makeRng(seed * 4096 + width * 31 + height);
    const count = Math.floor((width * height) / 450);
    const result: Array<{ x: number; y: number; dx: number; dy: number; alpha: string }> = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const y = rng() * height;
      const len = 2 + rng() * 4;
      const horizontal = rng() < 0.5;
      const jitter = (rng() - 0.5) * 0.45;
      const angle = horizontal ? jitter : Math.PI / 2 + jitter;
      const alpha = (0.06 + rng() * 0.08).toFixed(2);
      result.push({
        x,
        y,
        dx: Math.cos(angle) * len,
        dy: Math.sin(angle) * len,
        alpha,
      });
    }
    return result;
  }, [width, height, seed]);

  return (
    <>
      <Rect x={0} y={0} width={width} height={height} color="#FCFBF7" />
      {fibers.map((f, i) => (
        <Path
          key={i}
          path={`M ${f.x.toFixed(1)} ${f.y.toFixed(1)} l ${f.dx.toFixed(1)} ${f.dy.toFixed(1)}`}
          color={`rgba(140,115,75,${f.alpha})`}
          style="stroke"
          strokeWidth={0.6}
        />
      ))}
    </>
  );
}

// ---- brush-stroke target (procedural SkSL shader) ----

/**
 * SkSL fragment shader rendering a heavy-body acrylic brush stroke.
 *
 * Key principles (different from a watercolor / airbrush shader):
 * - Paint is OPAQUE in the body. Alpha is the mask only — no thickness
 *   modulation of alpha. Canvas tooth shows through only at the very
 *   tapered edges of the stroke, not throughout the body.
 * - Bristle texture modulates BRIGHTNESS, not opacity. The noise field
 *   is treated as a height map; peaks read as light hitting impasto
 *   ridges, valleys read as shadow between bristle grooves. This is
 *   what gives the "thick paint with body" feel vs. flat transparency.
 * - All luminance modulation is uniform across RGB channels — never
 *   per-channel — so the color never shifts hue. Heavy body acrylic
 *   stays the same color throughout the stroke; only brightness varies.
 * - Stroke edges are sharper (steeper smoothstep) so the stroke reads
 *   as having a defined boundary, not an airbrushed plume.
 * - A darker rim at the inner edge of the mask simulates paint pooling
 *   where bristles deposit extra pigment at the brush border.
 * - High-frequency grain layer adds subtle pigment-particle texture.
 */
const PAINT_BRUSH_SKSL = `
uniform float2 size;
uniform float4 paintColor;

float hash21(float2 p) {
  return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453);
}

float vnoise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + float2(1.0, 0.0));
  float c = hash21(i + float2(0.0, 1.0));
  float d = hash21(i + float2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(float2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.07;
    a = a * 0.5;
  }
  return v;
}

half4 main(float2 coord) {
  float2 uv = coord / size;

  // ---- stroke shape mask: sharp body, fade only at the very edges ----
  float dy = abs(uv.y - 0.5) * 2.0;
  float yMask = 1.0 - smoothstep(0.72, 0.96, dy);
  float dx = abs(uv.x - 0.5) * 2.0;
  float xMask = 1.0 - smoothstep(0.92, 1.0, dx);
  float mask = yMask * xMask;
  if (mask < 0.01) {
    return half4(0.0);
  }

  // ---- bristle height field (thicker, fewer ridges) ----
  // Lower y-frequency makes each bristle band wider; fewer total bristles
  // across the stroke height. Reads as a wider, softer brush rather than
  // a dense fine-tooth brush.
  float bristle = fbm(float2(uv.x * 5.0, uv.y * 28.0));

  // ---- mid-scale paint thickness variation ----
  float blob = fbm(float2(uv.x * 3.5, uv.y * 6.0));

  // ---- micro-scale pigment grain ----
  float grain = vnoise(float2(uv.x * 220.0, uv.y * 220.0));

  // ---- brightness modulation (a touch more texture than before) ----
  // ±8% on bristle, ±4.5% on blob, ±3.5% on grain. Still well below the
  // threshold that reads as "two-tone" but enough to feel tactile.
  float bristleLight = 0.92 + bristle * 0.16;
  float blobLight = 0.96 + blob * 0.08;
  float grainLight = 1.0 + (grain - 0.5) * 0.07;
  float brightness = bristleLight * blobLight * grainLight;

  // ---- edge rim: paint pools at the stroke boundary ----
  // Wider zone and stronger darkening — visible buildup band rather than
  // a faint nibble. Suggests bristles depositing extra pigment at the rim.
  float edgeDist = max(dy, dx);
  float rim = smoothstep(0.74, 0.94, edgeDist) * 0.24;
  brightness = brightness - rim;

  // ---- final color: uniform luminance multiplier on the base color ----
  // Same factor for R, G, B — color stays heavy-body acrylic hue, only
  // brightness varies. Never per-channel shift, which would read as watercolor.
  half3 col = half3(paintColor.rgb) * half(clamp(brightness, 0.0, 1.0));

  // Opacity is purely the mask — paint body is fully opaque, only the very
  // edges fade. Canvas tooth shows only at the soft taper, not under paint.
  return half4(col, half(mask));
}
`;

/**
 * Tint shader for the AI-generated brush stroke PNG.
 *
 * Reads a child shader (the brush image) and produces tinted, alpha-keyed
 * paint:
 *   - Chroma-keys white → transparent. The PNG has a white background
 *     (even though RGBA, the alpha channel was opaque-white), so a plain
 *     Multiply blend tinted the whole rectangle. Computing alpha from
 *     luminance gives us paint only where the image is darker than white.
 *   - Brightness from image luminance modulates the target color, so the
 *     bristle highlights / shadows / edge buildup baked into the PNG come
 *     through as bright/dark variations of the target hue.
 *   - Soft edge: smoothstep on luminance gives a gentle transparency ramp
 *     where bristles fade off, matching the brush's natural taper.
 *
 * Outputs pre-multiplied alpha as Skia expects.
 */
const PAINT_TINT_SKSL = `
uniform shader brush;
uniform float4 paintColor;

half4 main(float2 coord) {
  half4 src = brush.eval(coord);
  float lum = src.r * 0.299 + src.g * 0.587 + src.b * 0.114;

  // White-keyed alpha. Tighter threshold so bright bristle tips stay solidly
  // opaque (no transparency blend with the canvas behind). Only pixels very
  // close to pure white drop out, with a narrow soft taper.
  float keyed = 1.0 - smoothstep(0.93, 0.99, lum);
  float a = keyed * src.a;

  // Brightness from image luminance — normalize against 0.92 so the brightest
  // non-background pixels reach full target color saturation.
  float brightness = clamp(0.45 + (lum / 0.92) * 0.55, 0.45, 1.0);

  half3 col = half3(paintColor.rgb) * half(brightness);

  // Pre-multiplied alpha output.
  return half4(col * half(a), half(a));
}
`;

function hexToShaderRgba(hex: string): readonly [number, number, number, number] {
  const num = parseInt(hex.slice(1), 16);
  return [((num >> 16) & 0xff) / 255, ((num >> 8) & 0xff) / 255, (num & 0xff) / 255, 1] as const;
}

interface PaintBrushProps {
  hex: string;
  swatchHex: string | null;
  swatchScore: number | null;
}

function PaintBrush({ hex, swatchHex, swatchScore }: PaintBrushProps) {
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) });
  }, [enter]);
  const animStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 10 }],
  }));

  // Swatch reveal: a palette knife smears across the swoosh band, left to
  // right, and paint trails behind it. The reveal itself is a clip rect
  // whose right edge advances; a metallic-tinted knife sprite rides the
  // leading edge. ease-out-cubic over 780ms — the knife decelerates near
  // the end like an artist easing up at the end of a stroke.
  const swatchEnter = useSharedValue(0);
  useEffect(() => {
    if (swatchHex) {
      swatchEnter.value = 0;
      swatchEnter.value = withTiming(1, { duration: 1015, easing: Easing.out(Easing.cubic) });
    } else {
      swatchEnter.value = 0;
    }
  }, [swatchHex, swatchEnter]);
  // Reveal clip — width grows from 0 to (swatch width + small overshoot)
  // so the leading edge of the visible paint sweeps left → right.
  const SWATCH_LEFT = -60;
  const SWATCH_TOP = 82;
  const SWATCH_PAINT_W = STROKE_VIEWBOX_W * 0.485 + 20;
  const SWATCH_PAINT_H = STROKE_VIEWBOX_H * 0.485 + 12;
  const swatchClip = useDerivedValue(() => ({
    x: SWATCH_LEFT,
    y: SWATCH_TOP,
    width: SWATCH_PAINT_W * swatchEnter.value,
    height: SWATCH_PAINT_H,
  }));
  // Riding knife — procedural Skia blade, pointing up, blade only (no
  // handle, no hand). Travels at the clip's leading edge L→R. Fades in
  // at the very start and out at the very end so it doesn't pop on/off.
  const KNIFE_RIDE_START_X = -40;
  const KNIFE_RIDE_END_X = -40 + STROKE_VIEWBOX_W * 0.485;
  const KNIFE_RIDE_Y = SWATCH_TOP + SWATCH_PAINT_H / 2;
  const knifeRideMatrix = useDerivedValue(() => {
    const t = swatchEnter.value;
    const x = KNIFE_RIDE_START_X + (KNIFE_RIDE_END_X - KNIFE_RIDE_START_X) * t;
    const m = Skia.Matrix();
    m.translate(x, KNIFE_RIDE_Y);
    // Blade path is already drawn pointing up; no rotation/scale needed.
    return m;
  });
  const knifeRideOpacity = useDerivedValue(() => {
    const t = swatchEnter.value;
    if (t < 0.06) return t / 0.06;
    if (t > 0.9) return Math.max(0, (1 - t) / 0.1);
    return 1;
  });
  const swatchScoreStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, swatchEnter.value)),
    transform: [{ scale: 0.5 + swatchEnter.value * 0.5 }],
  }));

  // Target-stroke breathing removed — opacity-cycling caused alpha-blend
  // with the off-white canvas, which read as a color loop, not "alive".
  // Will revisit with a scale-only or shader-based effect later.

  // Score count-up: when swatchScore first appears, ramp the displayed
  // number from 0 to its final value over 700ms with ease-out-cubic. Plain
  // setInterval — light, predictable, and the only thing re-rendering is
  // the leaf Text node.
  const [displayScore, setDisplayScore] = useState(0);
  useEffect(() => {
    if (swatchScore === null) {
      setDisplayScore(0);
      return;
    }
    const targetRounded = Math.round(swatchScore);
    const start = Date.now();
    const duration = 700;
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(targetRounded * eased));
      if (t >= 1) clearInterval(id);
    }, 24);
    return () => clearInterval(id);
  }, [swatchScore]);

  // Target brush stroke asset — tight-cropped 567x163 RGBA, ~3.48:1.
  const brushImage = useImage(require('./assets/brushstroke-transparent2.png'));
  // Swatch shape applied when the player commits a mix via the palette knife.
  // Same dimensions/aspect as the brush so target and swatch can be compared
  // side-by-side at the same scale.
  const knifeImage = useImage(require('./assets/PaletteKnife.png'));

  const tintShader = useMemo(() => Skia.RuntimeEffect.Make(PAINT_TINT_SKSL), []);
  const paintShader = useMemo(() => Skia.RuntimeEffect.Make(PAINT_BRUSH_SKSL), []);

  const targetRgba = useMemo(() => hexToShaderRgba(hex), [hex]);
  const swatchRgba = useMemo(() => (swatchHex ? hexToShaderRgba(swatchHex) : null), [swatchHex]);

  return (
    <Animated.View style={[styles.swooshWrap, animStyle]}>
      <Canvas style={styles.swooshCanvas}>
        <TexturedCanvas width={STROKE_VIEWBOX_W} height={STROKE_VIEWBOX_H} />

        {/* TARGET brush stroke (left side). Static — breathing animation
            was removed because alpha-blending against the off-white canvas
            read as a looping color shift, not "alive". */}
        {brushImage && tintShader ? (
          <Rect x={0} y={0} width={STROKE_VIEWBOX_W} height={STROKE_VIEWBOX_H}>
            <Shader
              source={tintShader}
              uniforms={{ paintColor: targetRgba as unknown as number[] }}
            >
              <ImageShader
                image={brushImage}
                fit="contain"
                rect={{
                  x: -50,
                  y: 0,
                  width: STROKE_VIEWBOX_W * 0.485,
                  height: STROKE_VIEWBOX_H * 0.485,
                }}
                tx="decal"
                ty="decal"
              />
            </Shader>
          </Rect>
        ) : paintShader ? (
          <Rect x={0} y={0} width={STROKE_VIEWBOX_W} height={STROKE_VIEWBOX_H}>
            <Shader
              source={paintShader}
              uniforms={{
                size: [STROKE_VIEWBOX_W, STROKE_VIEWBOX_H],
                paintColor: targetRgba as unknown as number[],
              }}
            />
          </Rect>
        ) : null}

        {/* PLAYER SWATCH (right side, only when player has committed a mix).
            Wrapped in a Group whose `clip` rect grows left → right, so the
            paint reveals as if a palette knife is dragging it across the
            band. */}
        {swatchRgba && knifeImage && tintShader ? (
          <Group clip={swatchClip}>
            <Rect x={0} y={0} width={STROKE_VIEWBOX_W} height={STROKE_VIEWBOX_H}>
              <Shader
                source={tintShader}
                uniforms={{ paintColor: swatchRgba as unknown as number[] }}
              >
                <ImageShader
                  image={knifeImage}
                  fit="contain"
                  rect={{
                    x: -50,
                    y: 85,
                    width: STROKE_VIEWBOX_W * 0.485,
                    height: STROKE_VIEWBOX_H * 0.485,
                  }}
                  tx="decal"
                  ty="decal"
                />
              </Shader>
            </Rect>
          </Group>
        ) : null}

        {/* RIDING KNIFE — procedural blade pointing up, blade only, no
            handle. Travels at the leading edge of the reveal. Only present
            while the active reveal is in flight. */}
        {swatchRgba ? (
          <Group matrix={knifeRideMatrix} opacity={knifeRideOpacity}>
            <Path path={KNIFE_BLADE_PATH} color={KNIFE_BLADE_FILL} />
            <Path
              path={KNIFE_BLADE_PATH}
              color={KNIFE_BLADE_EDGE}
              style="stroke"
              strokeWidth={1.4}
            />
          </Group>
        ) : null}
      </Canvas>
      {swatchScore !== null && swatchHex ? (
        <Animated.Text style={[styles.swatchScoreText, swatchScoreStyle]}>
          {displayScore}%
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
}

// ---- paint blob (Skia) ----

function PaintBlob({ hex }: { hex: string }) {
  const { light, base, dark } = useMemo(
    () => ({
      light: lightenHex(hex, 0.42),
      base: hex,
      dark: darkenHex(hex, 0.32),
    }),
    [hex],
  );

  const cx = DOLLOP_CANVAS / 2;
  const cy = DOLLOP_CANVAS / 2;
  const r = DOLLOP_RADIUS;

  return (
    <Canvas style={styles.dollopCanvas}>
      <Circle cx={cx + 0.5} cy={cy + 4} r={r * 0.92} color="rgba(70,46,20,0.32)" />
      <Circle cx={cx} cy={cy} r={r}>
        <RadialGradient
          c={vec(cx - r * 0.3, cy - r * 0.35)}
          r={r * 1.8}
          colors={[light, base, dark]}
          positions={[0, 0.5, 1]}
        />
      </Circle>
      <Circle cx={cx - r * 0.32} cy={cy - r * 0.38} r={r * 0.22} color="rgba(255,255,255,0.55)" />
      <Circle cx={cx - r * 0.4} cy={cy - r * 0.44} r={r * 0.075} color="rgba(255,255,255,0.95)" />
    </Canvas>
  );
}

interface DollopProps {
  pigment: Pigment;
  index: number;
  label: string;
  onTap?: (pigmentId: string) => void;
  disabled?: boolean;
}

function Dollop({ pigment, index, label, onTap, disabled }: DollopProps) {
  const enter = useSharedValue(0);
  const press = useSharedValue(1);

  useEffect(() => {
    enter.value = withDelay(
      280 + index * 40,
      withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
  }, [enter, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: enter.value * (disabled ? 0.5 : 1),
    transform: [{ scale: 0.7 + 0.3 * enter.value }, { scale: press.value }],
  }));

  const onPressIn = () => {
    if (disabled) return;
    press.value = withSpring(0.9, { damping: 16, stiffness: 320 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const onPressOut = () => {
    press.value = withSpring(1, { damping: 14, stiffness: 200 });
  };
  const onPress = () => {
    if (disabled) return;
    onTap?.(pigment.id);
  };

  return (
    <Animated.View style={[styles.dollopCell, animatedStyle]}>
      <Pressable
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={onPress}
        style={styles.dollopPressable}
        disabled={disabled}
      >
        <PaintBlob hex={pigment.masstoneHex} />
        <Text style={styles.dollopName} numberOfLines={3}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ---- color rows ----

function PigmentRow({
  ids,
  startIndex,
  onTap,
  disabled,
}: {
  ids: ReadonlyArray<string>;
  startIndex: number;
  onTap?: (pigmentId: string) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.rowSection}>
      <View style={styles.rowCells}>
        {ids.map((id, i) => {
          const pigment = requirePigment(id);
          return (
            <Dollop
              key={id}
              pigment={pigment}
              index={startIndex + i}
              label={pigment.name}
              onTap={onTap}
              disabled={disabled}
            />
          );
        })}
      </View>
    </View>
  );
}

// ---- mixing area (now in the center of the palette) ----

// ---- knife-smear dollops ----

/**
 * A single knife-smear stamp within a dollop cluster. Multiple stamps stack
 * to build a "more paint" feel as the player taps the same pigment.
 */
interface Stamp {
  readonly id: string;
  readonly ox: number; // offset within cluster
  readonly oy: number;
  readonly rot: number; // degrees
  readonly scale: number;
}

/**
 * A pigment dollop on the mix area — a cluster of one or more knife-smear
 * stamps. Each tap on a pigment appends a stamp to its dollop (or creates
 * a new dollop if this pigment hasn't been placed yet). The number of
 * stamps IS the gram count consumed by the mixer.
 */
interface Dollop {
  readonly pigmentId: string;
  readonly hex: string;
  readonly x: number; // cluster center, in mix-area coords
  readonly y: number;
  readonly stamps: ReadonlyArray<Stamp>;
}

const MIX_AREA_CX = MIX_SQUARE / 2;
const MIX_AREA_CY = MIX_SQUARE / 2;
const STAMP_W = 76;
const STAMP_H = 24;

function makeStampOffsets(prevTaps: number): {
  ox: number;
  oy: number;
  rot: number;
  scale: number;
} {
  const spread = Math.min(40, 14 + prevTaps * 4);
  return {
    ox: (Math.random() - 0.5) * spread,
    oy: (Math.random() - 0.5) * spread * 0.7,
    rot: (Math.random() - 0.5) * 80, // -40..40 deg
    scale: 0.62 + Math.random() * 0.36, // 0.62..0.98
  };
}

function pickClusterCenter(existing: ReadonlyArray<Dollop>): { x: number; y: number } {
  let best = { x: MIX_AREA_CX, y: MIX_AREA_CY };
  for (let attempt = 0; attempt < 8; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 22 + Math.random() * 44;
    const x = MIX_AREA_CX + Math.cos(ang) * dist;
    const y = MIX_AREA_CY + Math.sin(ang) * dist * 0.85;
    const tooClose = existing.some((d) => Math.hypot(d.x - x, d.y - y) < 44);
    best = { x, y };
    if (!tooClose) return best;
  }
  return best;
}

/**
 * SkSL tint shader specifically for the palette-knife smear PNG. The PNG has
 * a near-white background; we read luminance, invert it to alpha, and fill
 * with the pigment hex. Produces pre-multiplied output. Mirrors the brush
 * stroke tint pattern (PAINT_TINT_SKSL) but tuned for the smaller smear:
 * tighter luminance cutoff so the smear body stays solidly opaque.
 */
const KNIFE_TINT_SKSL = `
uniform shader knife;
uniform float4 paintColor;

half4 main(float2 coord) {
  half4 src = knife.eval(coord);
  float lum = src.r * 0.299 + src.g * 0.587 + src.b * 0.114;

  // Anything brighter than ~0.92 fades out (background); anything darker is paint body.
  float keyed = 1.0 - smoothstep(0.86, 0.99, lum);
  float a = keyed * src.a;

  // Slight darkening at the deepest part of the smear for body, but uniform
  // across the bulk so the pigment hex reads true.
  float brightness = clamp(0.62 + (lum / 0.92) * 0.38, 0.62, 1.0);
  half3 col = half3(paintColor.rgb) * half(brightness);

  return half4(col * half(a), half(a));
}
`;

/**
 * KnifeSmear — a single Skia-rendered knife-tinted stamp. Lives INSIDE a
 * parent Canvas; uses ImageShader + tint shader to mask and color the
 * shared PaletteKnife.png. Position + rotation + scale supplied per-stamp.
 */
function KnifeSmear({
  hex,
  x,
  y,
  rot,
  scale,
  knifeImage,
  tintShader,
  stir,
  stirTargetHex,
  stirCenter,
}: {
  hex: string;
  x: number;
  y: number;
  rot: number; // degrees
  scale: number;
  knifeImage: ReturnType<typeof useImage>;
  tintShader: ReturnType<typeof Skia.RuntimeEffect.Make>;
  // Optional stir behavior. When `stir` (0→1) is present along with a
  // target hex + center, the stamp curves toward the center while its
  // color blends toward the target. Used for the mix-area auto-stir.
  stir?: ReturnType<typeof useSharedValue<number>>;
  stirTargetHex?: string | null;
  stirCenter?: { x: number; y: number } | null;
}) {
  // Per-stamp soft settle on mount.
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = withTiming(1, { duration: 440, easing: Easing.out(Easing.cubic) });
  }, [enter]);

  // Matrix folds: enter (settle) + optional stir (curved convergence).
  const matrix = useDerivedValue(() => {
    const e = enter.value;
    const t = stir ? stir.value : 0;
    // Convergence: lerp from (x,y) toward stirCenter with a perpendicular
    // swirl term so the path is a curve, not a straight line.
    let px = x;
    let py = y;
    if (stirCenter && t > 0) {
      const dx = stirCenter.x - x;
      const dy = stirCenter.y - y;
      const swirl = Math.sin(t * Math.PI) * 0.45;
      px = x + dx * t + -dy * swirl;
      py = y + dy * t + dx * swirl;
    }
    const baseRot = (rot * Math.PI) / 180;
    const stirRot = t * Math.PI * 0.55; // ~100° rotation across the stir
    const enterScale = scale * (0.6 + e * 0.4);
    const stirScale = 1 + Math.sin(t * Math.PI) * 0.12; // gentle bulge mid-stir
    const s = enterScale * stirScale;
    const m = Skia.Matrix();
    m.translate(px, py);
    m.rotate(baseRot + stirRot);
    m.scale(s, s);
    return m;
  });

  // Reactive paint color — blends from `hex` toward `stirTargetHex` as
  // stir progresses. Hex parsing is inline so the worklet stays self-
  // contained (no calls back into the JS thread).
  const paintColorUniform = useDerivedValue(() => {
    const t = stir ? stir.value : 0;
    const startN = parseInt(hex.slice(1), 16);
    const r0 = ((startN >> 16) & 0xff) / 255;
    const g0 = ((startN >> 8) & 0xff) / 255;
    const b0 = (startN & 0xff) / 255;
    if (!stirTargetHex || t === 0) return [r0, g0, b0, 1];
    const endN = parseInt(stirTargetHex.slice(1), 16);
    const r1 = ((endN >> 16) & 0xff) / 255;
    const g1 = ((endN >> 8) & 0xff) / 255;
    const b1 = (endN & 0xff) / 255;
    return [r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t, 1];
  });
  const uniforms = useDerivedValue(() => ({ paintColor: paintColorUniform.value }));

  if (!knifeImage || !tintShader) return null;
  const w = STAMP_W;
  const h = STAMP_H;
  return (
    <Group matrix={matrix} opacity={enter}>
      <Rect x={-w / 2} y={-h / 2} width={w} height={h}>
        <Shader source={tintShader} uniforms={uniforms}>
          <ImageShader
            image={knifeImage}
            fit="contain"
            rect={{ x: -w / 2, y: -h / 2, width: w, height: h }}
            tx="decal"
            ty="decal"
          />
        </Shader>
      </Rect>
    </Group>
  );
}

/**
 * TestDaubLayer — Skia canvas overlay that renders the brush's "test paint"
 * dabs as mini knife-smears (same Skia tint+mask pattern as the mix area).
 * Absolute-positioned over the swoosh canvas; matches its dimensions via
 * StyleSheet.absoluteFill so it shares the target band's coordinate system.
 */
function TestDaubLayer({
  strokes,
}: {
  strokes: ReadonlyArray<{
    id: string;
    hex: string;
    x: number;
    y: number;
    rot: number;
    scale: number;
  }>;
}) {
  const knifeImage = useImage(require('./assets/PaletteKnife.png'));
  const tintShader = useMemo(() => Skia.RuntimeEffect.Make(KNIFE_TINT_SKSL), []);
  if (strokes.length === 0) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      {strokes.map((ts) => (
        <KnifeSmear
          key={ts.id}
          hex={ts.hex}
          x={ts.x}
          y={ts.y}
          rot={ts.rot}
          scale={ts.scale}
          knifeImage={knifeImage}
          tintShader={tintShader}
        />
      ))}
    </Canvas>
  );
}

/**
 * RecipeReveal — wraps the recipe overlay so it fades + slides up on mount.
 * Only mounted while showRecipe is true, so the entry animation fires
 * every time the player opens the recipe. Dismiss is intentionally snap
 * (immediate unmount on close) so tapping × feels responsive.
 */
function RecipeReveal({ children }: { children: React.ReactNode }) {
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) });
  }, [enter]);
  const style = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 12 }],
  }));
  return (
    <Animated.View style={[styles.recipeOverlay, style]} pointerEvents="auto">
      {children}
    </Animated.View>
  );
}

const STIR_DURATION_MS = 1300;
const STIR_CENTER = { x: MIX_AREA_CX, y: MIX_AREA_CY };

function MixingArea({
  dollops,
  phase,
  mixingHex,
}: {
  dollops: ReadonlyArray<Dollop>;
  phase: 'placing' | 'mixing' | 'revealed';
  // When phase==='mixing', the final mixed hex that stamps blend toward.
  mixingHex: string | null;
}) {
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = withDelay(
      120,
      withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) }),
    );
  }, [enter]);
  const style = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 8 }],
  }));

  // Stir progress: 0=at-rest, 1=fully-mixed. When the player taps the
  // knife (phase → 'mixing'), stamps curve toward center and blend
  // colors toward the final hex over STIR_DURATION_MS.
  const stir = useSharedValue(0);
  useEffect(() => {
    if (phase === 'mixing' && mixingHex) {
      stir.value = 0;
      stir.value = withTiming(1, {
        duration: STIR_DURATION_MS,
        easing: Easing.inOut(Easing.cubic),
      });
    } else if (phase === 'placing') {
      stir.value = 0;
    }
    // phase==='revealed' leaves stir at its final value (≈1) until reset.
  }, [phase, mixingHex, stir]);

  const knifeImage = useImage(require('./assets/PaletteKnife.png'));
  const tintShader = useMemo(() => Skia.RuntimeEffect.Make(KNIFE_TINT_SKSL), []);

  const empty = dollops.length === 0;

  return (
    <Animated.View style={[styles.mixWrap, style]}>
      <View style={styles.mixSquareWrap}>
        <View style={styles.mixSquare}>
          <Canvas style={StyleSheet.absoluteFill}>
            <TexturedCanvas width={MIX_SQUARE} height={MIX_SQUARE} seed={71} />
            {dollops.map((d) =>
              d.stamps.map((s) => (
                <KnifeSmear
                  key={s.id}
                  hex={d.hex}
                  x={d.x + s.ox}
                  y={d.y + s.oy}
                  rot={s.rot}
                  scale={s.scale}
                  knifeImage={knifeImage}
                  tintShader={tintShader}
                  stir={stir}
                  stirTargetHex={mixingHex}
                  stirCenter={STIR_CENTER}
                />
              )),
            )}
          </Canvas>
          {empty ? <Text style={styles.mixHintText}>tap a pigment</Text> : null}
        </View>
      </View>
    </Animated.View>
  );
}

// ---- tools ----

const WOOD_HANDLE = '#8E6B3D';
const WOOD_HANDLE_DARK = '#6B4F2C';
const METAL_FERRULE = '#7A7A7A';
const METAL_FERRULE_DARK = '#4F4F4F';
const BRISTLES_LIGHT = '#F2E3C2';
const BRISTLES_DARK = '#C9AE7E';

function Brush() {
  const bristlesPath = 'M 4 17 ' + 'Q 10 8, 40 6 ' + 'L 50 12 L 50 22 L 40 28 ' + 'Q 10 26, 4 17 Z';
  return (
    <Canvas style={{ width: TOOL_CANVAS_W, height: TOOL_CANVAS_H }}>
      <Path
        path={'M 8 25 Q 18 23, 50 23 L 188 26 Q 188 31, 168 32 L 50 32 Q 18 31, 8 25 Z'}
        color="rgba(70,46,20,0.20)"
      />
      <Path path={bristlesPath}>
        <RadialGradient
          c={vec(22, 13)}
          r={36}
          colors={[BRISTLES_LIGHT, BRISTLES_DARK]}
          positions={[0, 1]}
        />
      </Path>
      <Path
        path="M 10 13 Q 26 11, 42 12"
        color="rgba(120,90,50,0.30)"
        style="stroke"
        strokeWidth={1}
      />
      <Path
        path="M 10 21 Q 26 23, 42 22"
        color="rgba(120,90,50,0.30)"
        style="stroke"
        strokeWidth={1}
      />
      <RoundedRect x={50} y={7} width={20} height={20} r={3} color={METAL_FERRULE}>
        <Shadow dx={0} dy={1} blur={2} color="rgba(0,0,0,0.30)" inner />
      </RoundedRect>
      <RoundedRect x={52} y={9} width={16} height={4} r={1.5} color="rgba(255,255,255,0.35)" />
      <RoundedRect x={68} y={10} width={128} height={14} r={6}>
        <RadialGradient
          c={vec(110, 12)}
          r={90}
          colors={[lightenHex(WOOD_HANDLE, 0.25), WOOD_HANDLE, WOOD_HANDLE_DARK]}
          positions={[0, 0.5, 1]}
        />
      </RoundedRect>
      <RoundedRect x={74} y={12} width={114} height={1.6} r={0.8} color="rgba(255,255,255,0.32)" />
    </Canvas>
  );
}

function PaletteKnife() {
  const bladePath = 'M 4 17 Q 10 11, 22 9 L 100 13 Q 104 17, 100 21 L 22 25 Q 10 23, 4 17 Z';
  return (
    <Canvas style={{ width: TOOL_CANVAS_W, height: TOOL_CANVAS_H }}>
      <Path
        path={'M 8 24 L 100 24 L 188 26 L 188 31 L 100 31 L 8 29 Z'}
        color="rgba(70,46,20,0.20)"
      />
      <Path path={bladePath}>
        <RadialGradient
          c={vec(24, 13)}
          r={70}
          colors={[lightenHex(METAL_FERRULE, 0.35), METAL_FERRULE, METAL_FERRULE_DARK]}
          positions={[0, 0.5, 1]}
        />
      </Path>
      <Path
        path="M 14 15 Q 50 13, 92 15"
        color="rgba(255,255,255,0.50)"
        style="stroke"
        strokeWidth={1.3}
      />
      <RoundedRect x={100} y={11} width={8} height={12} r={2} color={METAL_FERRULE_DARK} />
      <RoundedRect x={106} y={9} width={90} height={16} r={7}>
        <RadialGradient
          c={vec(140, 12)}
          r={70}
          colors={[lightenHex(WOOD_HANDLE, 0.25), WOOD_HANDLE, WOOD_HANDLE_DARK]}
          positions={[0, 0.5, 1]}
        />
      </RoundedRect>
      <RoundedRect x={114} y={11} width={76} height={1.6} r={0.8} color="rgba(255,255,255,0.32)" />
    </Canvas>
  );
}

// ---- thumb hole ----

function ThumbHole() {
  return (
    <View style={styles.thumbHoleWrap} pointerEvents="none">
      <Canvas style={styles.thumbHoleCanvas}>
        <Circle cx={THUMB_HOLE_R + 4} cy={THUMB_HOLE_R + 4} r={THUMB_HOLE_R} color={BG_CREAM}>
          <Shadow dx={0} dy={1.5} blur={3.5} color="rgba(0,0,0,0.45)" inner />
        </Circle>
      </Canvas>
    </View>
  );
}

// ---- screen ----

// Design viewport — Pixel 8 reference dimensions. The whole UI lives in a
// 412×892 canvas; the wrapper below scales it uniformly to fit any phone.
// Smaller phones → wrapper shrinks; larger phones → wrapper centers with
// margins. Replaces the per-element responsive layout we'd have to design
// otherwise. See safe + scaleStage styles + the scale calc in Screen.
const DESIGN_W = 412;
const DESIGN_H = 892;

function Screen() {
  const { width: screenW, height: screenH } = useWindowDimensions();
  // Scale to fit the smaller of the two ratios, never upscale beyond design.
  // Pixel 8 (~412×892) → scale ≈ 1. Pixel 6a (~412×780) → scale ≈ 0.87.
  // Tablet (~820×1180) → scale stays at 1 with surrounding cream margins.
  const scale = useMemo(
    () => Math.min(screenW / DESIGN_W, screenH / DESIGN_H, 1),
    [screenW, screenH],
  );

  const mixer = useMemo(() => new SubtractiveMixer(), []);
  // Target is a real-world color produced by mixing a random recipe through
  // the engine — achievable by construction, recipe known by construction.
  const [target, setTarget] = useState<RandomTarget>(() => pickRandomAchievableTarget(mixer));
  // Three-phase gameplay state. `placing` — player adds dollops. `mixing` —
  // brief transient during the knife-commit animation (a no-op currently;
  // slice 7 makes this a cinematic ~2.2s figure-8 sweep). `revealed` —
  // swatch laid down, score + hint shown, pigments and knife disabled.
  const [phase, setPhase] = useState<'placing' | 'mixing' | 'revealed'>('placing');
  // Dollops are the source of truth for the placement phase. Each dollop is
  // a pigment cluster of one or more knife-smear stamps. The mixer consumes
  // the derived (pigmentId, grams = stamp count) view of these.
  const [dollops, setDollops] = useState<ReadonlyArray<Dollop>>([]);
  // Committed swatch — what the player laid down with the palette knife.
  // Set only AFTER the stir animation completes, so the swatch-reveal
  // smear in the swoosh band fires after the mix-area stir, not at the
  // same time.
  const [swatchedHex, setSwatchedHex] = useState<string | null>(null);
  const [swatchedScore, setSwatchedScore] = useState<number | null>(null);
  // Final mixed hex during the stir transition (phase==='mixing'). Each
  // dollop stamp interpolates its color toward this hex while curving
  // toward the center of the mix square.
  const [mixingHex, setMixingHex] = useState<string | null>(null);
  // Holds the deferred swatch-reveal timer so it can be cancelled when
  // the player taps "new color" / "try again" mid-stir.
  const stirTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelStirTimer = useCallback(() => {
    if (stirTimerRef.current) {
      clearTimeout(stirTimerRef.current);
      stirTimerRef.current = null;
    }
  }, []);
  useEffect(() => cancelStirTimer, [cancelStirTimer]);
  // Ambient color-theory tip cycles while playing; contextual hint replaces
  // it after a swatch commit. nameForHex returns null for most targets —
  // the italic name slot stays empty in that common case.
  const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * COLOR_TIPS.length));
  const [hint, setHint] = useState<string | null>(null);
  // Recipe overlay visibility. Recipe is always available (we know the
  // mix that produced the target by construction). Toggle via the
  // "+ recipe" / "- hide" button in the target-actions row.
  const [showRecipe, setShowRecipe] = useState(false);
  // Test daubs — small mini knife-smear strokes the player lays via the
  // brush. They DON'T burn the commit; they're a "try before you commit"
  // affordance. Each carries its own random position + rotation + scale so
  // multiple daubs scatter across the target's textured band rather than
  // stacking in a neat row. Last 5 kept (FIFO).
  const [testStrokes, setTestStrokes] = useState<
    ReadonlyArray<{
      id: string;
      hex: string;
      x: number;
      y: number;
      rot: number;
      scale: number;
    }>
  >([]);

  const targetLab = useMemo(() => hexToLab(target.hex), [target.hex]);
  const targetName = useMemo(() => nameForHex(target.hex), [target.hex]);

  // Rotate ambient tips every 28s while no contextual hint is showing.
  useEffect(() => {
    if (hint) return;
    const id = setInterval(() => {
      setTipIndex((i) => (i + 1) % COLOR_TIPS.length);
    }, 28000);
    return () => clearInterval(id);
  }, [hint]);

  // Derive (pigmentId, grams) inputs from the dollop stamps — engine truth.
  const mixInputs = useMemo<ReadonlyArray<MixInput>>(
    () => dollops.map((d) => ({ pigmentId: d.pigmentId, grams: d.stamps.length })),
    [dollops],
  );

  // Live mixed color shown in the mix square. Score is NOT shown here —
  // it appears only after the player commits a swatch via the knife.
  const mixedHex = useMemo(() => {
    if (mixInputs.length === 0) return null;
    return labToHex(mixer.mix(mixInputs));
  }, [mixInputs, mixer]);

  const onPigmentTap = useCallback(
    (pigmentId: string) => {
      if (phase !== 'placing') return;
      setDollops((prev) => {
        const existing = prev.find((d) => d.pigmentId === pigmentId);
        const offsets = makeStampOffsets(existing ? existing.stamps.length : 0);
        const stamp: Stamp = {
          id: `s-${Date.now()}-${Math.random().toFixed(4)}`,
          ...offsets,
        };
        if (existing) {
          return prev.map((d) =>
            d.pigmentId === pigmentId ? { ...d, stamps: [...d.stamps, stamp] } : d,
          );
        }
        const pigment = requirePigment(pigmentId);
        const center = pickClusterCenter(prev);
        return [
          ...prev,
          {
            pigmentId,
            hex: pigment.masstoneHex,
            x: center.x,
            y: center.y,
            stamps: [stamp],
          },
        ];
      });
    },
    [phase],
  );

  const onKnifeTap = useCallback(() => {
    if (phase !== 'placing') return;
    if (mixInputs.length === 0) return;
    const lab = mixer.mix(mixInputs);
    const newSwatchHex = labToHex(lab);
    const score = mixer.score(targetLab, lab);
    const nextHint = suggestHint(target.hex, newSwatchHex);
    // Phase 1 (0 → STIR_DURATION_MS): mix-area stamps curve toward center
    // and blend their colors toward the final hex. swatchedHex stays null
    // so the swoosh-band reveal does NOT fire yet.
    setPhase('mixing');
    setMixingHex(newSwatchHex);
    setTestStrokes([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Phase 2 (after stir): set the swatched state. PaintBrush's reveal
    // effect fires on swatchedHex going non-null, so the knife-smear in
    // the swoosh now plays. Ref lets us cancel if the player resets.
    cancelStirTimer();
    stirTimerRef.current = setTimeout(() => {
      setSwatchedHex(newSwatchHex);
      setSwatchedScore(score);
      setHint(nextHint);
      setPhase('revealed');
      stirTimerRef.current = null;
    }, STIR_DURATION_MS);
  }, [phase, mixInputs, mixer, targetLab, target.hex, cancelStirTimer]);

  const onBrushTap = useCallback(() => {
    if (phase !== 'placing') return;
    if (mixInputs.length === 0) return;
    const hex = labToHex(mixer.mix(mixInputs));
    setTestStrokes((prev) => {
      // Scatter across the target band — ±28° rotation, scale 2.75–4.0
      // (≈5× the previous 0.55–0.80) so each test swatch reads as a real
      // paint sample rather than a tiny streak. Position range tightened
      // to keep the larger smears inside the swoosh, and we keep at most
      // 3 stored so they don't overlap into mush.
      const ts = {
        id: `t-${Date.now()}-${Math.random().toFixed(3)}`,
        hex,
        x: 110 + Math.random() * (DESIGN_W - 220),
        y: 36 + Math.random() * (STROKE_HEIGHT_PT - 90),
        rot: (Math.random() - 0.5) * 56,
        scale: 2.75 + Math.random() * 1.25,
      };
      const next = [...prev, ts];
      return next.slice(-3); // keep the most recent 3
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [phase, mixInputs, mixer]);

  const onNewTarget = useCallback(() => {
    cancelStirTimer();
    setTarget((cur) => pickRandomAchievableTarget(mixer, { excludeHex: cur.hex }));
    setPhase('placing');
    setDollops([]);
    setSwatchedHex(null);
    setSwatchedScore(null);
    setMixingHex(null);
    setHint(null);
    setShowRecipe(false);
    setTestStrokes([]);
    setTipIndex(Math.floor(Math.random() * COLOR_TIPS.length));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [mixer, cancelStirTimer]);

  const onTryAgain = useCallback(() => {
    // Same target. Reset dollops, swatch, score, hint, recipe overlay, test daubs.
    cancelStirTimer();
    setPhase('placing');
    setDollops([]);
    setSwatchedHex(null);
    setSwatchedScore(null);
    setMixingHex(null);
    setHint(null);
    setShowRecipe(false);
    setTestStrokes([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [cancelStirTimer]);

  const onClearMix = useCallback(() => {
    if (phase !== 'placing') return;
    setDollops([]);
    setTestStrokes([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [phase]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="dark" />
      <View style={styles.scaleStage}>
        <View style={[styles.scaleCanvas, { transform: [{ scale }] }]}>
          <View style={styles.headerWrap}>
            <Text style={styles.header}>Apps for Artists</Text>
          </View>

          {/* Target name — italic, only rendered when target hex maps to a known reference. */}
          {targetName ? (
            <View style={styles.targetNameRow}>
              <Text style={styles.targetName}>{targetName}</Text>
            </View>
          ) : null}

          {/* Swoosh + test daubs + recipe overlay — all share this card area. */}
          <View style={styles.swooshContainer}>
            <PaintBrush hex={target.hex} swatchHex={swatchedHex} swatchScore={swatchedScore} />
            {/* Test daubs — mini knife-smears scattered across the target band. */}
            <TestDaubLayer strokes={testStrokes} />
            {/* Target-actions row — pill buttons embedded in the swoosh band. */}
            <View style={styles.targetActionsOverlay}>
              {phase === 'revealed' ? (
                <>
                  <Pressable onPress={onTryAgain} style={styles.tBtn} hitSlop={6}>
                    <Text style={styles.tBtnText}>↺ try again</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setShowRecipe((s) => !s)}
                    style={[styles.tBtn, showRecipe ? styles.tBtnOn : null]}
                    hitSlop={6}
                  >
                    <Text style={[styles.tBtnText, showRecipe ? styles.tBtnTextOn : null]}>
                      {showRecipe ? '– hide' : '+ recipe'}
                    </Text>
                  </Pressable>
                  <Pressable onPress={onNewTarget} style={styles.tBtn} hitSlop={6}>
                    <Text style={styles.tBtnText}>↻ new color</Text>
                  </Pressable>
                </>
              ) : dollops.length > 0 ? (
                <>
                  <Pressable onPress={onClearMix} style={styles.tBtn} hitSlop={6}>
                    <Text style={styles.tBtnText}>× clear</Text>
                  </Pressable>
                  <Pressable onPress={onNewTarget} style={styles.tBtn} hitSlop={6}>
                    <Text style={styles.tBtnText}>↻ new color</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable onPress={onNewTarget} style={styles.tBtn} hitSlop={6}>
                  <Text style={styles.tBtnText}>↻ new color</Text>
                </Pressable>
              )}
            </View>
            {showRecipe ? (
              <RecipeReveal>
                <View style={styles.recipeHead}>
                  <Text style={styles.recipeTitle}>RECIPE</Text>
                  <Pressable
                    onPress={() => setShowRecipe(false)}
                    style={styles.recipeClose}
                    hitSlop={8}
                  >
                    <Text style={styles.recipeCloseText}>×</Text>
                  </Pressable>
                </View>
                <Text style={styles.recipeName} numberOfLines={1}>
                  {targetName ?? 'your color'}
                </Text>
                <View style={styles.recipeChips}>
                  {target.recipe.map((part) => {
                    const pigment = requirePigment(part.pigmentId);
                    return (
                      <View key={part.pigmentId} style={styles.recipeChip}>
                        <View
                          style={[styles.recipeDot, { backgroundColor: pigment.masstoneHex }]}
                        />
                        <Text style={styles.recipeChipText} numberOfLines={1}>
                          {pigment.name}
                        </Text>
                        <Text style={styles.recipeChipX}>×{part.grams}</Text>
                      </View>
                    );
                  })}
                </View>
              </RecipeReveal>
            ) : null}
          </View>

          {/* Tip bar — contextual hint after commit, otherwise ambient color-theory tip. */}
          <View style={styles.tipBar}>
            <Text style={hint ? styles.hintText : styles.tipText} numberOfLines={2}>
              {hint ?? COLOR_TIPS[tipIndex]}
            </Text>
          </View>

          <View style={styles.paletteShadow}>
            <View style={styles.paletteSurface}>
              {/* Mix area at the top of the palette; all three pigment rows
                  sit below it so the player's eye flows target → mix → pigments. */}
              <MixingArea dollops={dollops} phase={phase} mixingHex={mixingHex} />
              <PigmentRow
                ids={COOL_IDS}
                startIndex={0}
                onTap={onPigmentTap}
                disabled={phase !== 'placing'}
              />
              <PigmentRow
                ids={WARM_IDS}
                startIndex={4}
                onTap={onPigmentTap}
                disabled={phase !== 'placing'}
              />
              <PigmentRow
                ids={NEUTRAL_IDS}
                startIndex={8}
                onTap={onPigmentTap}
                disabled={phase !== 'placing'}
              />
              <View style={styles.toolsRow}>
                <Pressable
                  onPress={onBrushTap}
                  style={[
                    styles.toolBtn,
                    phase !== 'placing' || dollops.length === 0 ? styles.toolBtnDisabled : null,
                  ]}
                  disabled={phase !== 'placing' || dollops.length === 0}
                  hitSlop={6}
                >
                  <Brush />
                  <Text style={styles.toolLabel}>test</Text>
                </Pressable>
                <Pressable
                  onPress={onKnifeTap}
                  style={[
                    styles.toolBtn,
                    phase !== 'placing' || dollops.length === 0 ? styles.toolBtnDisabled : null,
                  ]}
                  disabled={phase !== 'placing' || dollops.length === 0}
                  hitSlop={6}
                >
                  <PaletteKnife />
                  <Text style={styles.toolLabel}>mix</Text>
                </Pressable>
              </View>
              <ThumbHole />
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  // Dev-only fluid-demo toggle. Lives behind __DEV__ so production builds
  // never see it. See apps/mobile/app/fluid-demo/README.md for the WebGL
  // paint exploration this enters.
  const [showFluidDemo, setShowFluidDemo] = useState(false);
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        {showFluidDemo ? (
          <FluidDemo onExit={() => setShowFluidDemo(false)} />
        ) : (
          <>
            <Screen />
            {__DEV__ && (
              <Pressable
                onPress={() => setShowFluidDemo(true)}
                style={styles.fluidDemoButton}
                accessibilityLabel="Open fluid sim demo (dev only)"
              >
                <Text style={styles.fluidDemoButtonText}>fluid</Text>
              </Pressable>
            )}
          </>
        )}
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const PALETTE_WOOD = '#D8B98C';
const BG_CREAM = '#F4EFE3';

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG_CREAM,
  },
  fluidDemoButton: {
    position: 'absolute',
    bottom: 20,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  fluidDemoButtonText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  safe: {
    flex: 1,
    backgroundColor: BG_CREAM,
  },

  // Responsive stage. The inner scaleCanvas is fixed at DESIGN_W × DESIGN_H
  // (412 × 892, Pixel 8 reference). The stage centers and clips it; the
  // canvas itself applies a uniform `transform: [{scale}]` so the whole UI
  // shrinks-to-fit on smaller phones and stays bounded on larger ones.
  scaleStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scaleCanvas: {
    width: DESIGN_W,
    height: DESIGN_H,
    paddingHorizontal: 16,
  },

  headerWrap: {
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 4,
  },
  header: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1C1C1A',
    letterSpacing: -0.3,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8A8579',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  sectionMeta: {
    fontSize: 11,
    color: '#8A8579',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },

  // Target name (italic, shown only when target maps to a named reference)
  targetNameRow: {
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 0,
    alignItems: 'flex-start',
  },
  targetName: {
    fontSize: 17,
    fontStyle: 'italic',
    fontWeight: '500',
    color: '#1C1C1A',
    letterSpacing: 0.1,
    lineHeight: 22,
  },

  // Tip bar (rotating ambient color-theory tip OR contextual post-commit hint)
  // Tight by design — eats minimum vertical so the palette panel stays in frame.
  tipBar: {
    marginHorizontal: 16,
    marginTop: 0,
    marginBottom: 2,
    minHeight: 18,
    maxHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tipText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#5C4022',
    textAlign: 'center',
    opacity: 0.78,
    lineHeight: 15,
  },
  hintText: {
    fontSize: 12,
    fontStyle: 'italic',
    fontWeight: '500',
    color: '#3D2B11',
    textAlign: 'center',
    opacity: 1,
    lineHeight: 15,
  },

  // Swoosh — container is the positioning ancestor for the recipe overlay
  swooshContainer: {
    position: 'relative',
  },
  swooshWrap: {
    marginTop: 4,
    marginBottom: 4,
  },

  // Recipe overlay (covers the swoosh area when "+ recipe" is toggled on).
  // Bottom inset leaves a strip for the embedded action pills so they
  // stay visible/tappable when the recipe is open.
  recipeOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    top: 4,
    bottom: 38,
    backgroundColor: 'rgba(244, 239, 227, 0.97)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  recipeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  recipeTitle: {
    fontSize: 10,
    letterSpacing: 2.2,
    color: '#8A8579',
    fontWeight: '600',
  },
  recipeClose: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipeCloseText: {
    fontSize: 20,
    color: '#5C4022',
    lineHeight: 22,
    fontWeight: '300',
  },
  recipeName: {
    fontFamily: undefined,
    fontStyle: 'italic',
    fontSize: 16,
    fontWeight: '500',
    color: '#1C1C1A',
    marginBottom: 6,
  },
  recipeChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  recipeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderRadius: 100,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 4,
    gap: 5,
  },
  recipeDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  recipeChipText: {
    fontSize: 10.5,
    color: '#3D2B11',
    fontWeight: '500',
    maxWidth: 130,
  },
  recipeChipX: {
    fontSize: 10,
    color: '#8A8579',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    marginLeft: 2,
  },

  // Target-actions row (pill buttons, between tip bar and palette) — legacy,
  // kept so the style array stays intact if anything references it.
  targetActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  // Action pills overlaid INSIDE the target swoosh band, anchored at the
  // bottom. Floats over the painted strokes / textured cream. zIndex above
  // test daubs but below the recipe overlay's close button.
  targetActionsOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    zIndex: 10,
  },
  tBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    // Frosted-cream pill — readable on top of the painted target band.
    backgroundColor: 'rgba(252, 247, 235, 0.78)',
    borderRadius: 100,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
  },
  tBtnSolo: {
    backgroundColor: 'transparent',
    opacity: 0.7,
  },
  tBtnOn: {
    backgroundColor: '#3D2B11',
  },
  tBtnText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#5C4022',
    letterSpacing: 0.2,
  },
  tBtnTextOn: {
    color: '#F4EFE3',
  },
  swooshCanvas: {
    width: '100%',
    height: STROKE_HEIGHT_PT,
  },

  // Mix square (now inside the palette panel)
  mixWrap: {
    marginVertical: 6,
    alignItems: 'stretch',
  },
  mixSquareWrap: {
    alignItems: 'center',
  },
  mixSquare: {
    width: MIX_SQUARE,
    height: MIX_SQUARE,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 5,
    elevation: 2,
    overflow: 'hidden',
    backgroundColor: '#FCFBF7',
  },
  mixHintText: {
    fontSize: 12,
    color: '#A8A395',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingHorizontal: 20,
  },

  // Action row (clear, new color) between mix square and warm row
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginTop: 6,
    marginBottom: 2,
  },
  actionButton: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.45)',
    borderRadius: 12,
  },
  actionButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#3D2B11',
    letterSpacing: 0.5,
  },

  // Swatch score — top-left corner, expressed as a percent. Only renders
  // when the mixed swatch is laid down (gated in JSX by swatchHex check).
  swatchScoreText: {
    position: 'absolute',
    left: 14,
    top: 6,
    fontSize: 18,
    fontWeight: '700',
    color: '#3D2B11',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },

  // Pressable wrapper around the procedural palette knife icon
  knifePressable: {
    alignItems: 'flex-start',
  },
  knifeDisabled: {
    opacity: 0.45,
  },

  // Tool row — horizontal, side-by-side test (brush) + mix (knife).
  toolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    gap: 18,
  },
  toolBtn: {
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  toolBtnDisabled: {
    opacity: 0.45,
  },
  toolLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#3D2B11',
    letterSpacing: 2,
    textTransform: 'uppercase',
    opacity: 0.7,
    marginTop: 2,
  },

  // Palette panel
  paletteShadow: {
    flex: 1,
    minHeight: 0,
    shadowColor: '#7A5B33',
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 6,
    borderRadius: 24,
    marginTop: 4,
    marginHorizontal: 14,
    marginBottom: 10,
  },
  paletteSurface: {
    flex: 1,
    backgroundColor: PALETTE_WOOD,
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },

  // Color rows
  rowSection: {
    marginVertical: 2,
  },
  rowLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5C3F1E',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginLeft: 4,
    marginBottom: 2,
  },
  rowCells: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
  },

  // Dollop
  dollopCell: {
    width: 80,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  dollopPressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dollopCanvas: {
    width: DOLLOP_CANVAS,
    height: DOLLOP_CANVAS,
  },
  dollopName: {
    fontSize: 10.5,
    color: '#3D2B11',
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
    width: 80,
    minHeight: 32,
    lineHeight: 13,
  },

  // Tools stacked at bottom
  toolsStack: {
    marginTop: 8,
    marginBottom: 2,
    alignItems: 'flex-start',
    paddingLeft: 4,
  },

  // Thumb hole
  thumbHoleWrap: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    width: (THUMB_HOLE_R + 4) * 2,
    height: (THUMB_HOLE_R + 4) * 2,
  },
  thumbHoleCanvas: {
    flex: 1,
  },
});
