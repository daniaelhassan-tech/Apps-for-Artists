/*
 * ScoreCard — the unified score-display visual used wherever a mix gets
 * scored: TodaysMix (running best across attempts, becomes the shareable
 * artifact on clear), ValueLesson (per-round value-only score).
 *
 * Composition: target+mix swatches side by side, big numeric score, ΔE
 * (or "ΔL" for value-only) caption, optional sub-line. Lays out tight so
 * it fits as a bottom card without crowding the canvas above.
 */

import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

export interface ScoreCardProps {
  /** 0-100 numeric score. */
  score: number;
  /** Distance label — "ΔE" for full color matching, "ΔL" for value-only. */
  deltaLabel?: string;
  /** Distance numeric value to render under the score. */
  deltaValue?: number;
  /** Optional sub-headline ("your best", "almost", "round 2 of 3"…). */
  caption?: string;
  /** Hex of the player's current best mix (right swatch). */
  mixHex: string;
  /** Hex of the target color (left swatch). */
  targetHex: string;
}

export function ScoreCard({
  score,
  deltaLabel = 'ΔE',
  deltaValue,
  caption,
  mixHex,
  targetHex,
}: ScoreCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.swatchPair}>
        <View style={[styles.swatch, { backgroundColor: targetHex }]} accessibilityLabel="target" />
        <View style={[styles.swatch, { backgroundColor: mixHex }]} accessibilityLabel="your best" />
      </View>
      <View style={styles.numbers}>
        {caption != null && <Text style={styles.caption}>{caption}</Text>}
        <Text style={styles.scoreNumber}>{Math.round(score)}</Text>
        {deltaValue != null && (
          <Text style={styles.deltaText}>
            {deltaLabel} {deltaValue.toFixed(1)}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    backgroundColor: '#FFFFFF',
    padding: space.s3,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  swatchPair: {
    flexDirection: 'row',
    gap: 4,
  },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: radius.swatchCard,
    borderWidth: 1,
    borderColor: colors.line,
  },
  numbers: {
    flex: 1,
  },
  caption: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  scoreNumber: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
    lineHeight: type.displayM,
  },
  deltaText: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginTop: 2,
  },
});
