import { PIGMENTS, type Pigment } from '@afa/paint-data';
import {
  Canvas,
  Circle,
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

const DOLLOP_RADIUS = 26;
const DOLLOP_CANVAS = (DOLLOP_RADIUS + 8) * 2; // extra space for cast shadow
const COLUMNS = 4;
const DOLLOP_ENTER_BASE_DELAY = 240;
const DOLLOP_ENTER_STAGGER = 50;
const TARGET_HEIGHT = 92;

// ---- color utilities (kept local — pure UI helpers, not gameplay logic) ----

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

// ---- paint blob (Skia) ----

interface PaintBlobProps {
  hex: string;
}

/**
 * A 3D-feeling paint dollop drawn with Skia:
 * - cast shadow on the palette beneath the blob,
 * - radial gradient from highlight (top-left) through base to shadow (bottom-right),
 * - soft glossy highlight ellipse, and
 * - a tiny bright sparkle to suggest a wet specular pinpoint.
 *
 * All overlays use rgba alpha — they compose over any base color without
 * needing color-specific math.
 */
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
      {/* Cast shadow beneath blob — warm-brown to harmonize with wood palette. */}
      <Circle cx={cx + 0.5} cy={cy + 5} r={r * 0.92} color="rgba(70,46,20,0.32)" />

      {/* Main blob with off-center radial gradient. Highlight side: top-left. */}
      <Circle cx={cx} cy={cy} r={r}>
        <RadialGradient
          c={vec(cx - r * 0.3, cy - r * 0.35)}
          r={r * 1.8}
          colors={[light, base, dark]}
          positions={[0, 0.5, 1]}
        />
      </Circle>

      {/* Glossy highlight — soft white ellipse near top-left. */}
      <Circle cx={cx - r * 0.32} cy={cy - r * 0.38} r={r * 0.22} color="rgba(255,255,255,0.55)" />

      {/* Sparkle — tight specular pinpoint for the wet-paint feel. */}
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

// ---- target ----

interface TargetCardProps {
  hex: string;
}

function TargetCard({ hex }: TargetCardProps) {
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) });
  }, [enter]);
  const style = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 8 }],
  }));

  return (
    <Animated.View style={[styles.targetWrap, style]}>
      <View style={styles.targetHeader}>
        <Text style={styles.targetLabel}>match this color</Text>
        <Text style={styles.targetHex}>{hex}</Text>
      </View>
      <Canvas style={styles.targetCanvas}>
        <RoundedRect x={0} y={0} width={1200} height={TARGET_HEIGHT} r={18} color={hex}>
          <Shadow dx={0} dy={4} blur={10} color="rgba(0,0,0,0.12)" inner={false} />
        </RoundedRect>
      </Canvas>
    </Animated.View>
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
          <Text style={styles.subheader}>{PIGMENTS.length} pigments · v0.1</Text>
        </View>
        <TargetCard hex={target} />
        <View style={styles.paletteShadow}>
          <View style={styles.paletteSurface}>
            <View style={styles.dollopGrid}>
              {PIGMENTS.map((pigment, index) => (
                <Dollop key={pigment.id} pigment={pigment} index={index} />
              ))}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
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
  },
  headerWrap: {
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 8,
  },
  header: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1C1C1A',
    letterSpacing: -0.5,
  },
  subheader: {
    fontSize: 12,
    color: '#8A8579',
    marginTop: 2,
  },
  targetWrap: {
    marginTop: 6,
    marginBottom: 16,
  },
  targetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  targetLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8A8579',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  targetHex: {
    fontSize: 11,
    color: '#8A8579',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  targetCanvas: {
    width: '100%',
    height: TARGET_HEIGHT,
  },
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
    paddingVertical: 8,
    paddingHorizontal: 10,
    overflow: 'hidden',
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
});
