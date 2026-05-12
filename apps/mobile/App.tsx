import { PIGMENTS } from '@afa/paint-data';
import { Canvas, RoundedRect, Shadow } from '@shopify/react-native-skia';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const TILE_SWATCH_HEIGHT = 100;

interface PigmentTileProps {
  name: string;
  ciCode: string;
  masstoneHex: string;
  index: number;
}

function PigmentTile({ name, ciCode, masstoneHex, index }: PigmentTileProps) {
  // Entrance: each tile fades in and rises 12pt, staggered ~60ms apart.
  const enterProgress = useSharedValue(0);
  // Press feedback: spring-scale on tap.
  const pressScale = useSharedValue(1);

  useEffect(() => {
    enterProgress.value = withDelay(
      index * 60,
      withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
  }, [enterProgress, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: enterProgress.value,
    transform: [{ translateY: (1 - enterProgress.value) * 12 }, { scale: pressScale.value }],
  }));

  const onPressIn = () => {
    pressScale.value = withSpring(0.96, { damping: 18, stiffness: 320 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const onPressOut = () => {
    pressScale.value = withSpring(1, { damping: 14, stiffness: 220 });
  };

  return (
    <Animated.View style={[styles.tile, animatedStyle]}>
      <Pressable onPressIn={onPressIn} onPressOut={onPressOut} style={styles.tilePressable}>
        <Canvas style={styles.swatchCanvas}>
          <RoundedRect
            x={0}
            y={0}
            width={1000}
            height={TILE_SWATCH_HEIGHT}
            r={28}
            color={masstoneHex}
          >
            <Shadow dx={0} dy={3} blur={8} color="rgba(0,0,0,0.10)" inner={false} />
          </RoundedRect>
        </Canvas>
        <Text style={styles.tileName} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.tileCode}>{ciCode}</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function App() {
  // Header fades in once, slightly faster than tiles, no delay.
  const headerOpacity = useSharedValue(0);
  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) });
  }, [headerOpacity]);
  const headerStyle = useAnimatedStyle(() => ({ opacity: headerOpacity.value }));

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <Animated.View style={[styles.headerWrap, headerStyle]}>
          <Text style={styles.header}>Apps for Artists</Text>
          <Text style={styles.subheader}>v0.1 palette · {PIGMENTS.length} pigments</Text>
        </Animated.View>
        <ScrollView contentContainerStyle={styles.grid}>
          {PIGMENTS.map((pigment, index) => (
            <PigmentTile
              key={pigment.id}
              name={pigment.name}
              ciCode={pigment.ciCode}
              masstoneHex={pigment.masstoneHex}
              index={index}
            />
          ))}
          <View style={styles.gridFooter} />
        </ScrollView>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FAFAF7',
  },
  safe: {
    flex: 1,
  },
  headerWrap: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  header: {
    fontSize: 30,
    fontWeight: '700',
    color: '#1C1C1A',
    letterSpacing: -0.5,
  },
  subheader: {
    fontSize: 14,
    color: '#7A7A75',
    marginTop: 4,
  },
  grid: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  tile: {
    width: '48%',
    marginBottom: 14,
  },
  tilePressable: {
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 1,
  },
  swatchCanvas: {
    width: '100%',
    height: TILE_SWATCH_HEIGHT,
    marginBottom: 10,
  },
  tileName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1C1C1A',
    minHeight: 32,
  },
  tileCode: {
    fontSize: 11,
    color: '#7A7A75',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  gridFooter: {
    height: 40,
    width: '100%',
  },
});
