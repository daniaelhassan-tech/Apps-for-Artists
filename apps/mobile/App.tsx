import { PIGMENTS, type Pigment } from '@afa/paint-data';
import {
  Canvas,
  Circle,
  Group,
  Path,
  RadialGradient,
  RoundedRect,
  Shadow,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const DOLLOP_RADIUS = 24;
const DOLLOP_CANVAS = (DOLLOP_RADIUS + 8) * 2;
const COLUMNS = 4;
const DOLLOP_ENTER_BASE_DELAY = 300;
const DOLLOP_ENTER_STAGGER = 50;

const SWOOSH_VIEWBOX_W = 1200;
const SWOOSH_VIEWBOX_H = 130;
const SWOOSH_HEIGHT_PT = 96;

const MIX_HEIGHT_PT = 80;
const TOOLS_ROW_HEIGHT = 56;
const THUMB_HOLE_RADIUS = 18;
const THUMB_HOLE_INSET = 14;

// ---- color utilities (local UI helpers) ----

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

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hp < 1) [r1, g1, b1] = [c, x, 0];
  else if (hp < 2) [r1, g1, b1] = [x, c, 0];
  else if (hp < 3) [r1, g1, b1] = [0, c, x];
  else if (hp < 4) [r1, g1, b1] = [0, x, c];
  else if (hp < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const m = l - c / 2;
  const to255 = (v: number) =>
    Math.max(0, Math.min(255, Math.round((v + m) * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${to255(r1)}${to255(g1)}${to255(b1)}`.toUpperCase();
}

function makeTargetHex(): string {
  const h = Math.random() * 360;
  const s = 0.5 + Math.random() * 0.3;
  const l = 0.4 + Math.random() * 0.25;
  return hslToHex(h, s, l);
}

// ---- swoosh target ----

/**
 * Build a brush-stroke shape: tapered ends, swollen middle. Two cubic Bezier
 * curves (top and bottom edges) sharing endpoints at left and right tips.
 */
function buildSwooshPath(w: number, h: number): string {
  const midY = h / 2;
  const peak = h * 0.34;
  const x1 = w * 0.03;
  const x2 = w * 0.97;
  // Slight asymmetric tilt: right end a hair lower for natural feel.
  const rightY = midY + 4;
  const topC1x = w * 0.18;
  const topC1y = midY - peak * 1.5;
  const topC2x = w * 0.78;
  const topC2y = midY - peak * 1.5;
  const botC1x = w * 0.78;
  const botC1y = midY + peak * 1.5;
  const botC2x = w * 0.18;
  const botC2y = midY + peak * 1.5;
  return (
    `M ${x1} ${midY} ` +
    `C ${topC1x} ${topC1y}, ${topC2x} ${topC2y}, ${x2} ${rightY} ` +
    `C ${botC1x} ${botC1y}, ${botC2x} ${botC2y}, ${x1} ${midY} Z`
  );
}

interface PaintSwooshProps {
  hex: string;
}

function PaintSwoosh({ hex }: PaintSwooshProps) {
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) });
  }, [enter]);
  const animStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 10 }],
  }));

  const path = useMemo(() => buildSwooshPath(SWOOSH_VIEWBOX_W, SWOOSH_VIEWBOX_H), []);
  const { light, base, dark } = useMemo(
    () => ({
      light: lightenHex(hex, 0.36),
      base: hex,
      dark: darkenHex(hex, 0.28),
    }),
    [hex],
  );

  return (
    <Animated.View style={[styles.swooshWrap, animStyle]}>
      <View style={styles.swooshHeader}>
        <Text style={styles.swooshLabel}>match this color</Text>
        <Text style={styles.swooshHex}>{hex}</Text>
      </View>
      <Canvas style={styles.swooshCanvas}>
        <Path path={path}>
          <RadialGradient
            c={vec(SWOOSH_VIEWBOX_W * 0.35, SWOOSH_VIEWBOX_H * 0.3)}
            r={SWOOSH_VIEWBOX_W * 0.7}
            colors={[light, base, dark]}
            positions={[0, 0.45, 1]}
          />
        </Path>
        {/* Soft inner highlight along the top curve, creates a wet sheen */}
        <Path path={path}>
          <RadialGradient
            c={vec(SWOOSH_VIEWBOX_W * 0.4, SWOOSH_VIEWBOX_H * 0.15)}
            r={SWOOSH_VIEWBOX_W * 0.3}
            colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0)']}
            positions={[0, 1]}
          />
        </Path>
      </Canvas>
    </Animated.View>
  );
}

// ---- mixing area ----

function MixingArea() {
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

  return (
    <Animated.View style={[styles.mixWrap, style]}>
      <View style={styles.mixHeader}>
        <Text style={styles.mixLabel}>your mix</Text>
        <Text style={styles.mixScoreHint}>—</Text>
      </View>
      <View style={styles.mixWell}>
        <Text style={styles.mixHintText}>scoop a color with the brush or knife</Text>
      </View>
    </Animated.View>
  );
}

// ---- paint blob (Skia) ----

interface PaintBlobProps {
  hex: string;
}

function PaintBlob({ hex }: PaintBlobProps) {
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
      <Circle cx={cx + 0.5} cy={cy + 5} r={r * 0.92} color="rgba(70,46,20,0.32)" />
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
}

function Dollop({ pigment, index }: DollopProps) {
  const enter = useSharedValue(0);
  const press = useSharedValue(1);

  useEffect(() => {
    enter.value = withDelay(
      DOLLOP_ENTER_BASE_DELAY + index * DOLLOP_ENTER_STAGGER,
      withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) }),
    );
  }, [enter, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ scale: 0.7 + 0.3 * enter.value }, { scale: press.value }],
  }));

  const onPressIn = () => {
    press.value = withSpring(0.9, { damping: 16, stiffness: 320 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const onPressOut = () => {
    press.value = withSpring(1, { damping: 14, stiffness: 200 });
  };

  return (
    <Animated.View style={[styles.dollopCell, animatedStyle]}>
      <Pressable onPressIn={onPressIn} onPressOut={onPressOut} style={styles.dollopPressable}>
        <PaintBlob hex={pigment.masstoneHex} />
        <Text style={styles.dollopCode} numberOfLines={1}>
          {pigment.ciCode}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ---- tools: brush and palette knife ----

const TOOL_CANVAS_W = 180;
const TOOL_CANVAS_H = TOOLS_ROW_HEIGHT;

const WOOD_HANDLE = '#8E6B3D';
const WOOD_HANDLE_DARK = '#6B4F2C';
const METAL_FERRULE = '#7A7A7A';
const METAL_FERRULE_DARK = '#4F4F4F';
const BRISTLES_LIGHT = '#F2E3C2';
const BRISTLES_DARK = '#C9AE7E';

/**
 * Stylized paintbrush. Three parts left-to-right: bristles (cream teardrop),
 * silver ferrule, wooden handle. Tilted slightly so it doesn't read as a flat
 * icon. Drawn with Skia Path + RoundedRect; fully decorative for now — will
 * become interactive in the gameplay step.
 */
function Brush() {
  // Bristles: triangular path with rounded tip on the left.
  // Approximate dims: total length ~150, vertical center at 28.
  const bristlesPath =
    'M 8 28 ' + 'Q 14 18, 48 14 ' + 'L 60 22 L 60 34 L 48 42 ' + 'Q 14 38, 8 28 Z';

  return (
    <Canvas style={{ width: TOOL_CANVAS_W, height: TOOL_CANVAS_H }}>
      <Group
        transform={[{ rotate: -0.12 }, { translateX: 4 }, { translateY: 0 }]}
        origin={vec(80, 28)}
      >
        {/* Cast shadow */}
        <Path
          path={
            'M 10 36 ' +
            'Q 18 32, 50 32 ' +
            'L 150 36 ' +
            'Q 150 40, 130 42 ' +
            'L 50 42 ' +
            'Q 18 42, 10 36 Z'
          }
          color="rgba(70,46,20,0.18)"
        />

        {/* Bristles */}
        <Path path={bristlesPath}>
          <RadialGradient
            c={vec(30, 22)}
            r={40}
            colors={[BRISTLES_LIGHT, BRISTLES_DARK]}
            positions={[0, 1]}
          />
        </Path>
        {/* Bristle streaks (slightly darker strokes for texture) */}
        <Path
          path="M 14 24 Q 30 21, 46 20"
          color="rgba(120,90,50,0.25)"
          style="stroke"
          strokeWidth={1.2}
        />
        <Path
          path="M 14 32 Q 30 33, 46 34"
          color="rgba(120,90,50,0.25)"
          style="stroke"
          strokeWidth={1.2}
        />

        {/* Ferrule (metal band) */}
        <RoundedRect x={58} y={16} width={22} height={24} r={3} color={METAL_FERRULE}>
          <Shadow dx={0} dy={1} blur={2} color="rgba(0,0,0,0.30)" inner />
        </RoundedRect>
        {/* Ferrule highlight */}
        <RoundedRect x={60} y={18} width={18} height={6} r={1.5} color="rgba(255,255,255,0.35)" />

        {/* Handle */}
        <RoundedRect x={78} y={20} width={100} height={16} r={7}>
          <RadialGradient
            c={vec(120, 22)}
            r={80}
            colors={[lightenHex(WOOD_HANDLE, 0.25), WOOD_HANDLE, WOOD_HANDLE_DARK]}
            positions={[0, 0.5, 1]}
          />
        </RoundedRect>
        {/* Handle gloss line */}
        <RoundedRect x={86} y={22} width={84} height={2} r={1} color="rgba(255,255,255,0.32)" />
      </Group>
    </Canvas>
  );
}

/**
 * Stylized palette knife. Triangular flat metal blade with a small offset bend
 * at the wooden handle. Smaller silhouette than the brush.
 */
function PaletteKnife() {
  // Blade: long triangle with rounded tip.
  const bladePath = 'M 6 28 Q 12 22, 26 20 L 92 24 Q 96 28, 92 32 L 26 36 Q 12 34, 6 28 Z';

  return (
    <Canvas style={{ width: TOOL_CANVAS_W, height: TOOL_CANVAS_H }}>
      <Group
        transform={[{ rotate: 0.18 }, { translateX: 0 }, { translateY: 4 }]}
        origin={vec(80, 28)}
      >
        {/* Cast shadow */}
        <Path
          path={'M 10 36 L 92 36 L 150 38 L 150 42 L 92 42 L 10 40 Z'}
          color="rgba(70,46,20,0.18)"
        />

        {/* Blade */}
        <Path path={bladePath}>
          <RadialGradient
            c={vec(30, 22)}
            r={70}
            colors={[lightenHex(METAL_FERRULE, 0.35), METAL_FERRULE, METAL_FERRULE_DARK]}
            positions={[0, 0.5, 1]}
          />
        </Path>
        {/* Blade gloss streak */}
        <Path
          path="M 16 26 Q 50 24, 86 26"
          color="rgba(255,255,255,0.50)"
          style="stroke"
          strokeWidth={1.5}
        />

        {/* Bend/neck (short dark band where blade meets handle) */}
        <RoundedRect x={92} y={22} width={10} height={12} r={2} color={METAL_FERRULE_DARK} />

        {/* Handle */}
        <RoundedRect x={100} y={20} width={70} height={16} r={7}>
          <RadialGradient
            c={vec(135, 22)}
            r={60}
            colors={[lightenHex(WOOD_HANDLE, 0.25), WOOD_HANDLE, WOOD_HANDLE_DARK]}
            positions={[0, 0.5, 1]}
          />
        </RoundedRect>
        {/* Handle gloss line */}
        <RoundedRect x={108} y={22} width={56} height={2} r={1} color="rgba(255,255,255,0.32)" />
      </Group>
    </Canvas>
  );
}

// ---- thumb hole ----

function ThumbHole() {
  return (
    <View style={styles.thumbHoleWrap} pointerEvents="none">
      <Canvas style={styles.thumbHoleCanvas}>
        <Circle
          cx={THUMB_HOLE_RADIUS + 4}
          cy={THUMB_HOLE_RADIUS + 4}
          r={THUMB_HOLE_RADIUS}
          color={BG_CREAM}
        >
          <Shadow dx={0} dy={2} blur={4} color="rgba(0,0,0,0.45)" inner />
        </Circle>
      </Canvas>
    </View>
  );
}

// ---- screen ----

export default function App() {
  const target = useMemo(makeTargetHex, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <View style={styles.headerWrap}>
          <Text style={styles.header}>Apps for Artists</Text>
        </View>

        <PaintSwoosh hex={target} />
        <MixingArea />

        <View style={styles.paletteShadow}>
          <View style={styles.paletteSurface}>
            <View style={styles.toolsRow}>
              <View style={styles.toolSlot}>
                <Brush />
              </View>
              <View style={styles.toolSlot}>
                <PaletteKnife />
              </View>
            </View>
            <View style={styles.dollopGrid}>
              {PIGMENTS.map((pigment, index) => (
                <Dollop key={pigment.id} pigment={pigment} index={index} />
              ))}
            </View>
            <ThumbHole />
          </View>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const PALETTE_WOOD = '#D8B98C';
const BG_CREAM = '#F4EFE3';
const MIX_WELL_BG = '#FBF7EE';

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG_CREAM,
  },
  safe: {
    flex: 1,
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

  // Swoosh
  swooshWrap: {
    marginTop: 6,
    marginBottom: 12,
  },
  swooshHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  swooshLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8A8579',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  swooshHex: {
    fontSize: 11,
    color: '#8A8579',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  swooshCanvas: {
    width: '100%',
    height: SWOOSH_HEIGHT_PT,
  },

  // Mix area
  mixWrap: {
    marginBottom: 14,
  },
  mixHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  mixLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8A8579',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  mixScoreHint: {
    fontSize: 11,
    color: '#8A8579',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  mixWell: {
    height: MIX_HEIGHT_PT,
    backgroundColor: MIX_WELL_BG,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(138,133,121,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 1,
  },
  mixHintText: {
    fontSize: 12,
    color: '#A8A395',
    fontStyle: 'italic',
  },

  // Palette
  paletteShadow: {
    shadowColor: '#7A5B33',
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 6,
    borderRadius: 28,
    flex: 1,
  },
  paletteSurface: {
    flex: 1,
    backgroundColor: PALETTE_WOOD,
    borderRadius: 28,
    paddingVertical: 6,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  toolsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    height: TOOLS_ROW_HEIGHT,
  },
  toolSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dollopGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  dollopCell: {
    width: `${100 / COLUMNS}%`,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  dollopPressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dollopCanvas: {
    width: DOLLOP_CANVAS,
    height: DOLLOP_CANVAS,
  },
  dollopCode: {
    fontSize: 9,
    color: '#6B4F2C',
    fontWeight: '600',
    marginTop: 0,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },

  // Thumb hole (absolute, bottom-right)
  thumbHoleWrap: {
    position: 'absolute',
    bottom: THUMB_HOLE_INSET,
    right: THUMB_HOLE_INSET,
    width: (THUMB_HOLE_RADIUS + 4) * 2,
    height: (THUMB_HOLE_RADIUS + 4) * 2,
  },
  thumbHoleCanvas: {
    flex: 1,
  },
});
