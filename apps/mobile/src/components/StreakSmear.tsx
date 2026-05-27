/*
 * Streak smear — the horizontal indicator beneath the greeting. Width of
 * the filled portion = clamp(streak / 30, 0, 1) * track width. The label
 * is right-aligned.
 *
 * v1 uses a plain colored bar instead of the masked PaletteKnife smear
 * PNG; the masked variant is a follow-up (needs react-native-svg or a
 * tinted-image fallback per platform).
 */

import { StyleSheet, Text, View } from 'react-native';

import { colors, space, type } from '../theme';

interface StreakSmearProps {
  streak: number;
  height?: number;
}

export function StreakSmear({ streak, height = 22 }: StreakSmearProps) {
  const pct = Math.max(0, Math.min(1, streak / 30));
  return (
    <View style={styles.row}>
      <View style={[styles.track, { height }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${pct * 100}%`,
              backgroundColor: colors.accent,
              height,
            },
          ]}
        />
      </View>
      <Text style={styles.label}>
        {streak} day {streak === 1 ? 'streak' : 'streak'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
  },
  track: {
    flex: 1,
    backgroundColor: colors.paperWarm,
    borderRadius: 6,
    overflow: 'hidden',
  },
  fill: {
    borderRadius: 6,
  },
  label: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    fontWeight: '600',
    minWidth: 80,
    textAlign: 'right',
  },
});
