/*
 * Home — the NYT-Games-shape root of the journey shell after Orientation.
 *
 * Sections (top to bottom):
 *   1. Top chrome: hamburger (drawer; Phase 4) + Studio orb (→ My Studio; Phase 9).
 *   2. Greeting line — time-of-day driven.
 *   3. Streak smear.
 *   4. Today card — not-cleared or cleared state.
 *   5. Calendar — current month.
 *
 * Phase 3 wires the layout; navigation off-Home is stubbed until later
 * phases land (Drawer in 4, TodaysMix wrapper in 5, Share in 6, My Studio
 * in 9).
 */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Calendar } from '../components/Calendar';
import { ShareModal } from '../components/ShareModal';
import { StreakSmear } from '../components/StreakSmear';
import { TodayCard } from '../components/TodayCard';
import { targetForDate } from '../data/dailyTargets';
import { timeOfDayGreeting, todayIso } from '../lib/date';
import { loadJourneyState, type JourneyState } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

interface HomeProps {
  onOpenDrawer?: () => void;
  onOpenStudio?: () => void;
  onBeginTodaysMix?: () => void;
  onTryAgain?: () => void;
  onShare?: () => void;
}

export function Home({
  onOpenDrawer,
  onOpenStudio,
  onBeginTodaysMix,
  onTryAgain,
  onShare,
}: HomeProps) {
  // Loaded once at mount; refresh on focus is a follow-up.
  const [state] = useState<JourneyState>(() => loadJourneyState());
  const iso = todayIso();
  const target = targetForDate(iso);
  const cleared = state.cleared[iso];
  const [shareOpen, setShareOpen] = useState(false);

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onOpenDrawer}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
        >
          <Text style={styles.iconGlyph}>☰</Text>
        </Pressable>
        <Pressable
          onPress={onOpenStudio}
          accessibilityRole="button"
          accessibilityLabel="My studio"
          style={({ pressed }) => [styles.studioOrb, pressed && styles.iconBtnPressed]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.greeting}>{timeOfDayGreeting()}</Text>
        {/* Played-state TodayCard owns the streak smear internally;
            non-played state shows the smear above so the player still
            sees their streak when they haven't mixed yet. */}
        {cleared == null && (
          <View style={styles.smearWrap}>
            <StreakSmear streak={state.streak} />
          </View>
        )}
        <View style={styles.todayCardWrap}>
          <TodayCard
            dateLabel={iso}
            target={{ name: target.name, hex: target.hex }}
            cleared={cleared}
            streak={state.streak}
            onBegin={() => onBeginTodaysMix?.()}
            onTryAgain={() => onTryAgain?.()}
            onShare={() => {
              setShareOpen(true);
              onShare?.();
            }}
          />
        </View>
        <View style={styles.calendarWrap}>
          <Text style={styles.calendarLabel}>this month</Text>
          <Calendar currentIso={iso} cleared={state.cleared} />
        </View>
      </ScrollView>
      {cleared && (
        <ShareModal
          visible={shareOpen}
          onClose={() => setShareOpen(false)}
          dateLabel={iso}
          streak={state.streak}
          target={{ name: target.name, hex: target.hex, recipe: target.recipe }}
          cleared={cleared}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  topChrome: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
    paddingBottom: space.s2,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  iconBtnPressed: { opacity: 0.6 },
  iconGlyph: {
    fontSize: 22,
    color: colors.ink,
    fontWeight: '600',
  },
  studioOrb: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: colors.accent,
    borderWidth: 1,
    borderColor: colors.accentDeep,
  },
  scroll: {
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
    paddingBottom: space.s6,
  },
  greeting: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
    marginBottom: space.s3,
  },
  smearWrap: {
    marginBottom: space.s5,
  },
  todayCardWrap: {
    marginBottom: space.s5,
  },
  calendarWrap: {
    backgroundColor: colors.paperWarm,
    padding: space.s4,
    borderRadius: radius.card,
  },
  calendarLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkQuiet,
    marginBottom: space.s3,
  },
});
