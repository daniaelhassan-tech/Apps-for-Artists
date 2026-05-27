/*
 * Calendar — current month grid. Today is rendered as an ultramarine
 * outline (no fill). Past cleared days are filled with their bestHex.
 * Past skipped days are soft dashed. Future days are dimmed.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { JourneyState } from '../lib/journeyState';
import { buildMonthGrid } from '../lib/date';
import { colors, radius, space, type } from '../theme';

interface CalendarProps {
  currentIso: string;
  cleared: JourneyState['cleared'];
  onPressDay?: (iso: string) => void;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function Calendar({ currentIso, cleared, onPressDay }: CalendarProps) {
  const cells = buildMonthGrid(currentIso);
  return (
    <View>
      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((d, i) => (
          <Text key={i} style={styles.weekday}>
            {d}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((cell, i) => {
          if (cell.day == null) {
            return <View key={i} style={styles.cell} />;
          }
          const clearedDay = cleared[cell.iso!];
          const isCleared = clearedDay != null;
          return (
            <Pressable
              key={i}
              onPress={() => onPressDay?.(cell.iso!)}
              accessibilityRole="button"
              accessibilityLabel={cell.iso!}
              disabled={cell.isFuture || (!cell.isToday && !isCleared)}
              style={({ pressed }) => [
                styles.cell,
                styles.dayCell,
                cell.isToday && styles.today,
                isCleared && !cell.isToday && { backgroundColor: clearedDay.bestHex },
                cell.isFuture && styles.future,
                !cell.isToday && !isCleared && !cell.isFuture && styles.skipped,
                pressed && { opacity: 0.6 },
              ]}
            >
              <Text
                style={[
                  styles.cellText,
                  cell.isToday && styles.todayText,
                  isCleared && !cell.isToday && styles.clearedText,
                  cell.isFuture && styles.futureText,
                ]}
              >
                {cell.day}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const CELL = 36;

const styles = StyleSheet.create({
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: space.s2,
  },
  weekday: {
    width: CELL,
    fontSize: type.caption,
    color: colors.inkQuiet,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    rowGap: space.s2,
  },
  cell: {
    width: CELL,
    height: CELL,
    borderRadius: radius.swatchCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCell: {
    backgroundColor: colors.paperWarm,
  },
  today: {
    backgroundColor: colors.paper,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  future: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderStyle: 'dashed',
  },
  skipped: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  cellText: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    fontWeight: '600',
  },
  todayText: {
    color: colors.accent,
    fontWeight: '700',
  },
  clearedText: {
    color: colors.paper,
    fontWeight: '700',
  },
  futureText: {
    color: colors.inkQuiet,
    opacity: 0.5,
  },
});
