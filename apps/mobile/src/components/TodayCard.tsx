/*
 * Today card — the hero element on Home. Two states:
 *   - Not-played: caption + "Mix this <target>" + swatch + Begin CTA.
 *   - Played:     caption + celebratory title + 6-swatch strip (best
 *                 outlined) + attempt count + ↺ retry + Share button.
 *
 * The played state surfaces regardless of how well the player did —
 * any final score is shown, no "cleared" framing. See Dania 2026-05-29.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ClearedDay } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

export interface TodayTarget {
  /** Pretty name shown in the headline (lowercased in render). */
  name: string;
  /** sRGB hex; rendered as the target swatch. */
  hex: string;
}

interface TodayCardProps {
  dateLabel: string;
  target: TodayTarget;
  cleared?: ClearedDay;
  onBegin: () => void;
  onTryAgain: () => void;
  onShare: () => void;
}

export function TodayCard({
  dateLabel,
  target,
  cleared,
  onBegin,
  onTryAgain,
  onShare,
}: TodayCardProps) {
  if (cleared) {
    return (
      <View style={styles.card}>
        <Text style={styles.caption}>final · {dateLabel}</Text>
        <Text style={styles.title}>Nicely mixed.</Text>
        <View style={styles.strip}>
          {Array.from({ length: 6 }).map((_, i) => {
            const hex = cleared.attempts[i];
            const isBest =
              hex != null &&
              hex === cleared.bestHex &&
              cleared.attempts.indexOf(cleared.bestHex) === i;
            return (
              <View
                key={i}
                style={[
                  styles.stripSlot,
                  hex
                    ? { backgroundColor: hex, borderColor: 'transparent' }
                    : { backgroundColor: colors.paperWarm, borderColor: colors.line },
                  isBest && styles.stripSlotBest,
                ]}
              />
            );
          })}
        </View>
        <Text style={styles.attemptsCount}>{cleared.attempts.length} of 6 swatches</Text>
        <Pressable
          onPress={onTryAgain}
          accessibilityRole="button"
          accessibilityLabel="Try again"
          style={({ pressed }) => [styles.linkAction, pressed && styles.pressed]}
        >
          <Text style={styles.linkActionText}>↺ Try again</Text>
        </Pressable>
        <Pressable
          onPress={onShare}
          accessibilityRole="button"
          accessibilityLabel="Share your streak"
          style={({ pressed }) => [
            styles.ctaAccent,
            styles.ctaTilted,
            pressed && styles.ctaPressed,
          ]}
        >
          <Text style={styles.ctaText}>Share your streak!</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.caption}>today · {dateLabel}</Text>
      <Text style={styles.title}>Mix this {target.name.toLowerCase()}.</Text>
      <View style={[styles.targetSwatch, { backgroundColor: target.hex }]} />
      <Pressable
        onPress={onBegin}
        accessibilityRole="button"
        accessibilityLabel="Begin today's mix"
        style={({ pressed }) => [styles.ctaAccent, pressed && styles.ctaPressed]}
      >
        <Text style={styles.ctaText}>Begin</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    padding: space.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  caption: {
    fontSize: type.caption,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkQuiet,
  },
  title: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    marginTop: space.s1,
    marginBottom: space.s3,
    letterSpacing: -0.3,
  },
  targetSwatch: {
    height: 56,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
    borderColor: colors.line,
  },
  strip: {
    flexDirection: 'row',
    gap: space.s2,
    marginTop: space.s2,
  },
  stripSlot: {
    flex: 1,
    height: 44,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
  },
  stripSlotBest: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  attemptsCount: {
    fontSize: 10,
    color: colors.inkQuiet,
    marginTop: space.s3,
    textAlign: 'center',
  },
  linkAction: {
    paddingVertical: space.s2,
    alignItems: 'center',
    marginTop: space.s1,
  },
  linkActionText: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    fontWeight: '600',
  },
  pressed: { opacity: 0.6 },
  ctaAccent: {
    backgroundColor: colors.accent,
    paddingHorizontal: space.s5,
    paddingVertical: space.s3,
    borderRadius: 999,
    alignSelf: 'center',
    marginTop: space.s4,
  },
  ctaPressed: {
    backgroundColor: colors.accentDeep,
  },
  ctaTilted: {
    transform: [{ rotate: '-2deg' }],
    marginTop: space.s3,
  },
  ctaText: {
    color: colors.paper,
    fontSize: type.bodyM,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
