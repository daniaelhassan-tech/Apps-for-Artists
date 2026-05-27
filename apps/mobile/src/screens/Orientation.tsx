/*
 * Orientation — first-launch screen. One-shot: shown only when
 * `journeyState.orientationDone` is false. On Begin, persists `true` and
 * advances to Home.
 *
 * Visual: six dollops bloom staggered (scale 0 → 1, opacity 0 → 1,
 * ease-out-back) under the headline. Dollop colors rotate through the
 * Carder starter set so the bloom previews the palette the player will
 * use on Day 1.
 */

import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { patchJourneyState } from '../lib/journeyState';
import { colors, space, type } from '../theme';

const DOLLOP_COLORS = [
  '#1E2D8F', // Ultramarine (accent)
  '#E5311D', // Cadmium Red (warm)
  '#F2C200', // Cadmium Yellow
  '#F1ECE0', // Titanium White on paper-warm chip
  '#1A1A18', // Ink (Carbon Black analog)
  '#5A3B26', // Burnt Sienna analog
];

interface OrientationProps {
  onBegin: () => void;
}

export function Orientation({ onBegin }: OrientationProps) {
  const dollopAnims = useRef(DOLLOP_COLORS.map(() => new Animated.Value(0))).current;
  const headlineAnim = useRef(new Animated.Value(0)).current;
  const ctaAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(headlineAnim, {
      toValue: 1,
      duration: 600,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();

    const stagger = Animated.stagger(
      90,
      dollopAnims.map((a) =>
        Animated.timing(a, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.back(1.4)),
          useNativeDriver: true,
        }),
      ),
    );
    stagger.start(() => {
      Animated.timing(ctaAnim, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    });
  }, [dollopAnims, headlineAnim, ctaAnim]);

  const handleBegin = () => {
    patchJourneyState({ orientationDone: true });
    onBegin();
  };

  return (
    <View style={styles.root}>
      <View style={styles.spacerTop} />
      <Animated.View
        style={[
          styles.headlineBlock,
          {
            opacity: headlineAnim,
            transform: [
              {
                translateY: headlineAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [12, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={styles.headline}>Meet Ultramarine.</Text>
        <Text style={styles.sub}>
          Mix the colors painters love.{'\n'}One a day or your whole palette.
        </Text>
      </Animated.View>

      <View style={styles.dollopRow}>
        {DOLLOP_COLORS.map((color, i) => (
          <Animated.View
            key={i}
            style={[
              styles.dollop,
              {
                backgroundColor: color,
                borderColor: color === '#F1ECE0' ? colors.line : 'transparent',
                opacity: dollopAnims[i],
                transform: [
                  {
                    scale: dollopAnims[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, 1],
                    }),
                  },
                ],
                borderTopLeftRadius: 60 + ((i * 7) % 20),
                borderTopRightRadius: 40 + ((i * 13) % 20),
                borderBottomRightRadius: 55 + ((i * 5) % 20),
                borderBottomLeftRadius: 45 + ((i * 11) % 20),
              },
            ]}
          />
        ))}
      </View>

      <View style={styles.spacerBottom} />

      <Animated.View
        style={{
          opacity: ctaAnim,
          transform: [
            {
              translateY: ctaAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [10, 0],
              }),
            },
          ],
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Begin"
          onPress={handleBegin}
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
        >
          <Text style={styles.ctaText}>Begin</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.paper,
    paddingHorizontal: space.s4,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  spacerTop: { height: space.s6 * 2 },
  spacerBottom: { flex: 1 },
  headlineBlock: {
    alignItems: 'center',
    marginBottom: space.s6,
  },
  headline: {
    fontSize: type.displayL,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  sub: {
    fontSize: type.bodyL,
    color: colors.inkSoft,
    marginTop: space.s3,
    lineHeight: type.bodyL * 1.5,
    textAlign: 'center',
  },
  dollopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.s3,
    maxWidth: 280,
  },
  dollop: {
    width: 56,
    height: 56,
    borderWidth: 1,
  },
  cta: {
    backgroundColor: colors.accent,
    paddingHorizontal: space.s6,
    paddingVertical: space.s3 + 2,
    borderRadius: 999,
    marginBottom: space.s6,
  },
  ctaPressed: {
    backgroundColor: colors.accentDeep,
  },
  ctaText: {
    color: colors.paper,
    fontSize: type.bodyL,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
