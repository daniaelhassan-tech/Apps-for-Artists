/*
 * ShareArtifact — the visual rendered into the share PNG. A fixed-size
 * card with wordmark, tagline, streak smear, celebratory title, the target,
 * and the player's swatches strip with the best outlined. Designed at a
 * Story-aspect 1080×1350; scales down to whatever the preview modal sizes
 * the parent View at.
 */

import { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

interface ShareArtifactProps {
  dateLabel: string;
  streak: number;
  target: { name: string; hex: string };
  attempts: string[];
  bestHex: string;
}

export const ShareArtifact = forwardRef<View, ShareArtifactProps>(function ShareArtifact(
  { dateLabel, streak, target, attempts, bestHex },
  ref,
) {
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.brand}>Ultramarine</Text>
        <Text style={styles.tagline}>Mix the colors painters love.</Text>
      </View>
      <View style={styles.streakRow}>
        <View style={styles.streakTrack}>
          <View style={[styles.streakFill, { width: `${Math.min(1, streak / 30) * 100}%` }]} />
        </View>
        <Text style={styles.streakLabel}>{streak} day streak</Text>
      </View>
      <Text style={styles.title}>Nicely mixed.</Text>
      <Text style={styles.caption}>
        {dateLabel} · {target.name}
      </Text>
      <View style={[styles.targetSwatch, { backgroundColor: target.hex }]} />
      <Text style={styles.stripLabel}>my swatches</Text>
      <View style={styles.strip}>
        {Array.from({ length: 6 }).map((_, i) => {
          const hex = attempts[i];
          const isBest = hex != null && hex === bestHex;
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
      <Text style={styles.footer}>play.ultramarine</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: 320,
    backgroundColor: colors.paper,
    padding: space.s5,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  header: {
    marginBottom: space.s4,
  },
  brand: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  tagline: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    marginTop: 2,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    marginBottom: space.s4,
  },
  streakTrack: {
    flex: 1,
    height: 18,
    backgroundColor: colors.paperWarm,
    borderRadius: 6,
    overflow: 'hidden',
  },
  streakFill: {
    height: 18,
    backgroundColor: colors.accent,
    borderRadius: 6,
  },
  streakLabel: {
    fontSize: type.bodyS,
    fontWeight: '600',
    color: colors.inkSoft,
  },
  title: {
    fontSize: type.displayL,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
    marginBottom: space.s1,
  },
  caption: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: space.s3,
  },
  targetSwatch: {
    height: 80,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: space.s4,
  },
  stripLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: space.s2,
  },
  strip: {
    flexDirection: 'row',
    gap: space.s2,
    marginBottom: space.s4,
  },
  stripSlot: {
    flex: 1,
    height: 36,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
  },
  stripSlotBest: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  footer: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    textAlign: 'center',
    marginTop: space.s2,
  },
});
