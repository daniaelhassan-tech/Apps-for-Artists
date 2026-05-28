/*
 * Practice hub — three lesson cards. Only Value is live; Hue + Temperature
 * are dimmed "coming soon" and gated by hueLesson / temperatureLesson
 * feature flags.
 */

import { getFlags } from '@afa/game-shell';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

interface PracticeProps {
  onOpenDrawer: () => void;
  onOpenValueLesson: () => void;
  onOpenFreePractice: () => void;
}

export function Practice({ onOpenDrawer, onOpenValueLesson, onOpenFreePractice }: PracticeProps) {
  const flags = getFlags();

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onOpenDrawer}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.iconGlyph}>☰</Text>
        </Pressable>
        <Text style={styles.title}>Practice</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <LessonCard
          title="Value"
          body="White, Black, and Ultramarine. Learn what value means before color."
          live
          onPress={onOpenValueLesson}
        />
        <LessonCard
          title="Free practice"
          body="Generate a new card and mix it with your active palette. Roll as many as you like."
          live
          onPress={onOpenFreePractice}
        />
        <LessonCard
          title="Hue"
          body="Coming soon. Color-wheel practice with the chromatic primaries."
          live={flags.hueLesson}
        />
        <LessonCard
          title="Temperature"
          body="Coming soon. Warm and cool, side by side."
          live={flags.temperatureLesson}
        />
      </ScrollView>
    </View>
  );
}

interface LessonCardProps {
  title: string;
  body: string;
  live?: boolean;
  onPress?: () => void;
}

function LessonCard({ title, body, live, onPress }: LessonCardProps) {
  const disabled = !live;
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        onPress?.();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title} lesson${disabled ? ' (coming soon)' : ''}`}
      style={({ pressed }) => [
        styles.card,
        disabled && styles.cardDimmed,
        pressed && !disabled && { opacity: 0.7 },
      ]}
    >
      <Text style={[styles.cardTitle, disabled && styles.cardTitleDimmed]}>{title}</Text>
      <Text style={[styles.cardBody, disabled && styles.cardBodyDimmed]}>{body}</Text>
      {disabled && <Text style={styles.soonPill}>coming soon</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  topChrome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
    paddingBottom: space.s3,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  iconGlyph: { fontSize: 22, color: colors.ink, fontWeight: '600' },
  title: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
  },
  scroll: {
    padding: space.s4,
    gap: space.s3,
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: space.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardDimmed: {
    backgroundColor: colors.paperWarm,
    borderColor: colors.lineSoft,
  },
  cardTitle: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: space.s1,
  },
  cardTitleDimmed: {
    color: colors.inkQuiet,
  },
  cardBody: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    lineHeight: type.bodyM * 1.5,
  },
  cardBodyDimmed: {
    color: colors.inkQuiet,
  },
  soonPill: {
    marginTop: space.s2,
    alignSelf: 'flex-start',
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});
