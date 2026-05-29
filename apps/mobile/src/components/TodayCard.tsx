/*
 * Today card — the hero element on Home. Two states:
 *   - Not-played: caption + "Mix this <target>" + swatch + Begin CTA.
 *   - Played:     score over "Nicely mixed." headline, 6-swatch strip
 *                 (best outlined), streak smear inside, share button.
 *                 Small ↺ icon-button in the top-right retries today.
 *
 * The played state surfaces regardless of how well the player did — any
 * final score is shown, no "cleared" framing (Dania 2026-05-29).
 *
 * The streak smear used to live above the card on Home; in the played
 * state it now lives inside the card just above the share button so
 * the card reads as the self-contained Pantone-card object. Home omits
 * the outer smear when the day is played.
 */

import { deltaE2000, hexToLab, scoreFromDeltaE } from '@afa/color-engine';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StreakSmear } from './StreakSmear';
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
  /** Player's consecutive-day streak, surfaced inside the played card. */
  streak: number;
  onBegin: () => void;
  onTryAgain: () => void;
  onShare: () => void;
}

export function TodayCard({
  dateLabel,
  target,
  cleared,
  streak,
  onBegin,
  onTryAgain,
  onShare,
}: TodayCardProps) {
  if (cleared) {
    const score = Math.round(
      scoreFromDeltaE(deltaE2000(hexToLab(target.hex), hexToLab(cleared.bestHex))),
    );
    return (
      <View style={styles.card}>
        <Pressable
          onPress={onTryAgain}
          accessibilityRole="button"
          accessibilityLabel="Try today again"
          style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.retryGlyph}>↺</Text>
        </Pressable>

        <Text style={styles.score}>{score}</Text>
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

        <View style={styles.streakWrap}>
          <StreakSmear streak={streak} height={8} />
        </View>

        <Pressable
          onPress={onShare}
          accessibilityRole="button"
          accessibilityLabel="Share my swatch"
          style={({ pressed }) => [styles.ctaAccent, pressed && styles.ctaPressed]}
        >
          <Text style={styles.ctaText}>Share my Swatch</Text>
        </Pressable>
      </View>
    );
  }

  // Not-played: dateLabel + target preview + Begin CTA. Streak lives
  // above the card on Home in this state (StreakSmear in Home.tsx).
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
    gap: space.s3,
    position: 'relative',
  },
  retryBtn: {
    position: 'absolute',
    top: space.s3,
    right: space.s3,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryGlyph: {
    fontSize: 16,
    color: colors.inkSoft,
    fontWeight: '600',
  },
  caption: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  score: {
    fontSize: 56,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -1.5,
    lineHeight: 56,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  targetSwatch: {
    height: 80,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
    borderColor: colors.line,
  },
  strip: {
    flexDirection: 'row',
    gap: space.s2,
  },
  stripSlot: {
    flex: 1,
    height: 32,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
  },
  stripSlotBest: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  streakWrap: {
    marginTop: space.s1,
  },
  ctaAccent: {
    backgroundColor: colors.accent,
    paddingVertical: space.s3,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: space.s1,
  },
  ctaPressed: {
    opacity: 0.7,
  },
  ctaText: {
    color: colors.paper,
    fontSize: type.bodyM,
    fontWeight: '700',
  },
});
