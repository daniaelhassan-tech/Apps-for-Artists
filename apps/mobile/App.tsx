import { PIGMENTS, type Pigment } from '@afa/paint-data';
import { Canvas, Circle, RoundedRect, Shadow } from '@shopify/react-native-skia';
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

const DOLLOP_RADIUS = 30;
const DOLLOP_CANVAS = (DOLLOP_RADIUS + 6) * 2;
const COLUMNS = 4;
const DOLLOP_ENTER_BASE_DELAY = 280;
const DOLLOP_ENTER_STAGGER = 55;

/**
 * Quick HSL → hex for target generation. Lives here (not in color-engine)
 * because it's a UI-side convenience for the polish step; the gameplay
 * step will replace this with a target generator inside the color-match mode.
 */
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
        <Canvas style={styles.dollopCanvas}>
          <Circle
            cx={DOLLOP_CANVAS / 2}
            cy={DOLLOP_CANVAS / 2}
            r={DOLLOP_RADIUS}
            color={pigment.masstoneHex}
          >
            <Shadow dx={0} dy={2} blur={6} color="rgba(0,0,0,0.22)" inner={false} />
          </Circle>
        </Canvas>
        <Text style={styles.dollopCode} numberOfLines={1}>
          {pigment.ciCode}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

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
    transform: [{ translateY: (1 - enter.value) * 10 }],
  }));

  return (
    <Animated.View style={[styles.targetWrap, style]}>
      <Text style={styles.targetLabel}>match this color</Text>
      <Canvas style={styles.targetCanvas}>
        <RoundedRect x={0} y={0} width={1200} height={130} r={20} color={hex}>
          <Shadow dx={0} dy={5} blur={14} color="rgba(0,0,0,0.14)" inner={false} />
        </RoundedRect>
      </Canvas>
      <Text style={styles.targetHex}>{hex}</Text>
    </Animated.View>
  );
}

export default function App() {
  // Target stays fixed for the session; gameplay step will add regenerate logic.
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
    paddingTop: 8,
    paddingBottom: 12,
  },
  header: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1C1C1A',
    letterSpacing: -0.5,
  },
  subheader: {
    fontSize: 13,
    color: '#8A8579',
    marginTop: 4,
  },
  targetWrap: {
    marginTop: 8,
    marginBottom: 20,
  },
  targetLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A8579',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginLeft: 4,
  },
  targetCanvas: {
    width: '100%',
    height: 130,
  },
  targetHex: {
    fontSize: 12,
    color: '#8A8579',
    marginTop: 8,
    marginLeft: 4,
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  paletteShadow: {
    shadowColor: '#7A5B33',
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 6,
    borderRadius: 32,
    marginTop: 4,
    flex: 1,
    maxHeight: 380,
  },
  paletteSurface: {
    flex: 1,
    backgroundColor: PALETTE_WOOD,
    borderRadius: 32,
    padding: 14,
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
    fontSize: 10,
    color: '#6B4F2C',
    fontWeight: '600',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },
});
