/*
 * MixFeedback — mid-mix score panel for Today's Mix.
 *
 * Sits below the canvas. Surfaces the diagnostic the player needs while
 * iterating:
 *   - One big aggregate score (0-100, centered, proud).
 *   - Three thin per-axis bars (value / hue / temperature) — so the
 *     player knows WHICH axis to fix on the next attempt.
 *   - Optional directional hint ("Lighter.", "Cooler — too warm.").
 *
 * Intentionally no swatches and no recipe — the in-canvas target + mix
 * chip cards already render those animations. Surfacing the same data
 * here was the overload Dania flagged on 2026-05-29.
 *
 * Gated by `newScoreUi` flag in TodaysMix. When the flag is off, the
 * older Pantone-style ScoreCard renders instead.
 */

import { axisScores, hexToLab, scoreFromDeltaE, deltaE2000 } from '@afa/color-engine';
import { StyleSheet, Text, View } from 'react-native';

import { colors, space, type } from '../theme';

interface MixFeedbackProps {
  /** Target color (hex) — used to compute per-axis distances. */
  targetHex: string;
  /** Player's mix color (hex) — usually their best mix this session. */
  mixHex: string;
  /** Optional directional hint from the feedback engine. */
  hint?: string | null;
  /** Optional caption ("your best", "cleared") in the top-right corner. */
  caption?: string;
}

export function MixFeedback({ targetHex, mixHex, hint, caption }: MixFeedbackProps) {
  const targetLab = hexToLab(targetHex);
  const mixLab = hexToLab(mixHex);
  const overall = Math.round(scoreFromDeltaE(deltaE2000(targetLab, mixLab)));
  const axes = axisScores(targetLab, mixLab);

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.scoreNumber}>{overall}</Text>
        {caption != null && caption.length > 0 && <Text style={styles.caption}>{caption}</Text>}
      </View>

      <View style={styles.bars}>
        <Bar label="value" value={axes.value} />
        <Bar label="hue" value={axes.hue} />
        <Bar label="temp" value={axes.temperature} />
      </View>

      {hint != null && hint.length > 0 && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <View style={styles.barRow}>
      <Text style={styles.barLabel}>{label}</Text>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.barValue}>{pct}</Text>
    </View>
  );
}

const BAR_HEIGHT = 6;
const BAR_LABEL_WIDTH = 56;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.s3,
    gap: space.s2,
    shadowColor: '#1A1A18',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: space.s2,
  },
  scoreNumber: {
    fontSize: 44,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -1,
    lineHeight: 48,
  },
  caption: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  bars: {
    gap: space.s1,
    marginTop: space.s1,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
  },
  barLabel: {
    width: BAR_LABEL_WIDTH,
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkSoft,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  barTrack: {
    flex: 1,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    backgroundColor: colors.paperWarm,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: colors.ink,
    borderRadius: BAR_HEIGHT / 2,
  },
  barValue: {
    width: 28,
    fontSize: type.bodyS,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    fontSize: type.bodyS,
    fontStyle: 'italic',
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: space.s1,
  },
});
