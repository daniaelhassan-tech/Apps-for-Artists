import { PIGMENTS, requirePigment, type Pigment } from '@afa/paint-data';
import {
  Canvas,
  Circle,
  Path,
  RadialGradient,
  Rect,
  RoundedRect,
  Shadow,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

// ---- sizing constants ----

const DOLLOP_RADIUS = 18;
const DOLLOP_CANVAS = (DOLLOP_RADIUS + 6) * 2;
const DOLLOP_TILE_W = DOLLOP_CANVAS;
const DOLLOP_TILE_H = DOLLOP_CANVAS + 12; // canvas + label

const DOLLOP_ENTER_BASE_DELAY = 320;
const DOLLOP_ENTER_STAGGER = 50;

const WHEEL_RING_RADIUS = 82; // distance from center of wheel to center of each dollop
const WHEEL_BOX = (WHEEL_RING_RADIUS + DOLLOP_TILE_W / 2 + 4) * 2;

const SWOOSH_VIEWBOX_W = 1200;
const SWOOSH_VIEWBOX_H = 140;
const SWOOSH_HEIGHT_PT = 102;

const MIX_SQUARE = 240;

const TOOL_CANVAS_W = 200;
const TOOL_CANVAS_H = 34;

const THUMB_HOLE_R = 16;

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

// ---- color wheel arrangement ----

/**
 * The 8 chromatic pigments mapped to angular positions on a 12-position
 * "clock" wheel. Angles in degrees, clockwise from 12 o'clock.
 * The arrangement encodes color temperature: yellows at top, reds right,
 * blues bottom, greens left — with each primary's two pigments straddling
 * the cardinal direction by their warm/cool bias.
 */
const WHEEL_LAYOUT: ReadonlyArray<{ id: string; angleDeg: number }> = [
  { id: 'PY175', angleDeg: 330 }, // cool greenish yellow (11 o'clock)
  { id: 'PY154', angleDeg: 30 }, //  warm reddish yellow (1 o'clock)
  { id: 'PR112', angleDeg: 60 }, //  warm yellowish red (2 o'clock)
  { id: 'PR122', angleDeg: 120 }, // cool bluish red (4 o'clock)
  { id: 'PB15:0', angleDeg: 150 }, // warm reddish blue (5 o'clock)
  { id: 'PB15:3', angleDeg: 210 }, // cool greenish blue (7 o'clock)
  { id: 'PG7', angleDeg: 240 }, //   cool bluish green (8 o'clock)
  { id: 'PG36', angleDeg: 300 }, //  warm yellowish green (10 o'clock)
];

const NEUTRAL_IDS: ReadonlyArray<string> = ['PBr7', 'PW6:1', 'PBk7', 'PW6'];

// ---- canvas weave texture ----

function CanvasWeave({ width, height }: { width: number; height: number }) {
  const horizontals = useMemo(() => {
    const lines: number[] = [];
    for (let y = 0; y < height; y += 7) lines.push(y);
    return lines;
  }, [height]);
  const verticals = useMemo(() => {
    const lines: number[] = [];
    for (let x = 0; x < width; x += 7) lines.push(x);
    return lines;
  }, [width]);

  return (
    <>
      <Rect x={0} y={0} width={width} height={height} color="#E9DEC4" />
      {horizontals.map((y) => (
        <Rect key={`h${y}`} x={0} y={y} width={width} height={1.2} color="rgba(150,118,70,0.16)" />
      ))}
      {verticals.map((x) => (
        <Rect key={`v${x}`} x={x} y={0} width={1.2} height={height} color="rgba(165,135,90,0.14)" />
      ))}
    </>
  );
}

// ---- swoosh target ----

function buildSwooshPath(w: number, h: number): string {
  const midY = h / 2;
  const peak = h * 0.34;
  const x1 = w * 0.04;
  const x2 = w * 0.96;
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
  const colors = useMemo(
    () => ({
      light: lightenHex(hex, 0.2),
      base: hex,
      dark: darkenHex(hex, 0.28),
      edge: darkenHex(hex, 0.55),
    }),
    [hex],
  );

  return (
    <Animated.View style={[styles.swooshWrap, animStyle]}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>match this color</Text>
        <Text style={styles.sectionMeta}>{hex}</Text>
      </View>
      <Canvas style={styles.swooshCanvas}>
        <CanvasWeave width={SWOOSH_VIEWBOX_W} height={SWOOSH_VIEWBOX_H} />
        <Path path={path} opacity={0.88}>
          <RadialGradient
            c={vec(SWOOSH_VIEWBOX_W * 0.35, SWOOSH_VIEWBOX_H * 0.3)}
            r={SWOOSH_VIEWBOX_W * 0.7}
            colors={[colors.light, colors.base, colors.dark]}
            positions={[0, 0.45, 1]}
          />
        </Path>
        <Path
          path={path}
          color={colors.edge}
          opacity={0.55}
          style="stroke"
          strokeWidth={4}
          strokeJoin="round"
        />
        <Path path={path}>
          <RadialGradient
            c={vec(SWOOSH_VIEWBOX_W * 0.4, SWOOSH_VIEWBOX_H * 0.15)}
            r={SWOOSH_VIEWBOX_W * 0.25}
            colors={['rgba(255,255,255,0.30)', 'rgba(255,255,255,0)']}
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
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>your mix</Text>
        <Text style={styles.sectionMeta}>—</Text>
      </View>
      <View style={styles.mixSquareWrap}>
        <View style={styles.mixSquare}>
          <Canvas style={StyleSheet.absoluteFill}>
            <CanvasWeave width={MIX_SQUARE} height={MIX_SQUARE} />
          </Canvas>
          <Text style={styles.mixHintText}>scoop a color with the brush or knife</Text>
        </View>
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
    <Animated.View style={[styles.dollopBase, animatedStyle]}>
      <Pressable onPressIn={onPressIn} onPressOut={onPressOut} style={styles.dollopPressable}>
        <PaintBlob hex={pigment.masstoneHex} />
        <Text style={styles.dollopCode} numberOfLines={1}>
          {pigment.ciCode}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ---- color wheel ----

function ColorWheel() {
  const wheelCenter = WHEEL_BOX / 2;

  return (
    <View style={styles.wheelWrap}>
      <Canvas style={styles.wheelGuideCanvas}>
        {/* Faint guide circle helps read the wheel arrangement. */}
        <Circle
          cx={wheelCenter}
          cy={wheelCenter}
          r={WHEEL_RING_RADIUS}
          color="rgba(107,79,44,0.18)"
          style="stroke"
          strokeWidth={1}
        />
      </Canvas>
      {WHEEL_LAYOUT.map((entry, i) => {
        const pigment = requirePigment(entry.id);
        const rad = (entry.angleDeg * Math.PI) / 180;
        const cellLeft = wheelCenter + WHEEL_RING_RADIUS * Math.sin(rad) - DOLLOP_TILE_W / 2;
        const cellTop = wheelCenter - WHEEL_RING_RADIUS * Math.cos(rad) - DOLLOP_TILE_H / 2;
        return (
          <View key={pigment.id} style={[styles.wheelDollopSlot, { left: cellLeft, top: cellTop }]}>
            <Dollop pigment={pigment} index={i} />
          </View>
        );
      })}
    </View>
  );
}

// ---- neutrals row ----

function NeutralsRow() {
  return (
    <View style={styles.neutralsRow}>
      {NEUTRAL_IDS.map((id, i) => {
        const pigment = requirePigment(id);
        return (
          <View key={pigment.id} style={styles.neutralCell}>
            <Dollop pigment={pigment} index={WHEEL_LAYOUT.length + i} />
          </View>
        );
      })}
    </View>
  );
}

// ---- tools: brush and palette knife ----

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

function Screen() {
  const target = useMemo(makeTargetHex, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="dark" />
      <View style={styles.headerWrap}>
        <Text style={styles.header}>Apps for Artists</Text>
      </View>

      <PaintSwoosh hex={target} />
      <MixingArea />

      <View style={styles.paletteShadow}>
        <View style={styles.paletteSurface}>
          <ColorWheel />
          <NeutralsRow />
          <View style={styles.toolsStack}>
            <Brush />
            <PaletteKnife />
          </View>
          <ThumbHole />
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        <Screen />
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
  safe: {
    flex: 1,
    paddingHorizontal: 16,
    backgroundColor: BG_CREAM,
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

  // Swoosh
  swooshWrap: {
    marginTop: 6,
    marginBottom: 10,
  },
  swooshCanvas: {
    width: '100%',
    height: SWOOSH_HEIGHT_PT,
  },

  // Mix square
  mixWrap: {
    marginBottom: 12,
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
    backgroundColor: '#FBF7EE',
  },
  mixHintText: {
    fontSize: 12,
    color: '#A8A395',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingHorizontal: 20,
  },

  // Palette
  paletteShadow: {
    shadowColor: '#7A5B33',
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 6,
    borderRadius: 24,
    marginTop: 4,
  },
  paletteSurface: {
    backgroundColor: PALETTE_WOOD,
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },

  // Wheel
  wheelWrap: {
    width: WHEEL_BOX,
    height: WHEEL_BOX,
    alignSelf: 'center',
    marginTop: 4,
  },
  wheelGuideCanvas: {
    position: 'absolute',
    width: WHEEL_BOX,
    height: WHEEL_BOX,
  },
  wheelDollopSlot: {
    position: 'absolute',
    width: DOLLOP_TILE_W,
    height: DOLLOP_TILE_H,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Dollop (base — no width, layout is by parent)
  dollopBase: {
    alignItems: 'center',
    justifyContent: 'center',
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
    marginTop: -2,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.4,
  },

  // Neutrals row (below wheel)
  neutralsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 4,
  },
  neutralCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Tools stacked at bottom (parallel: brush above knife)
  toolsStack: {
    marginTop: 6,
    marginBottom: 2,
    alignItems: 'flex-start',
    paddingLeft: 4,
  },

  // Thumb hole (absolute, bottom-right of palette)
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
