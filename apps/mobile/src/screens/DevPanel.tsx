/*
 * Developer panel — toggle every FeatureFlag. Hidden behind 5 taps on the
 * version label in Settings. Overrides persist to MMKV via setFlagOverride.
 *
 * Per docs/feature-flags.md: overrides are device-local; the "Reset all"
 * button restores the compile-time DEFAULT_FLAGS.
 */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import {
  DEFAULT_FLAGS,
  type FeatureFlags,
  getFlags,
  resetFlagOverrides,
  setFlagOverride,
} from '@afa/game-shell';

import { todayIso } from '../lib/date';
import { clearJourneyState, loadJourneyState, patchJourneyState } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

const FLAG_KEYS = Object.keys(DEFAULT_FLAGS) as (keyof FeatureFlags)[];

const FLAG_DESCRIPTIONS: Record<keyof FeatureFlags, string> = {
  valueTuner: 'Per-axis tuner UI in the Value lesson.',
  personalizedStudio: 'Cozy My Studio variant.',
  photoMatch: 'Photo Match game mode.',
  hueLesson: 'Hue practice lesson (color-wheel UI).',
  temperatureLesson: 'Temperature practice lesson.',
  noBlackMode: "Today's Mix no-black constraint.",
};

interface DevPanelProps {
  onBack: () => void;
}

export function DevPanel({ onBack }: DevPanelProps) {
  const [flags, setFlags] = useState<FeatureFlags>(() => getFlags());

  const toggle = (key: keyof FeatureFlags, value: boolean) => {
    setFlagOverride(key, value);
    setFlags(getFlags());
  };

  const reset = () => {
    resetFlagOverrides();
    setFlags(getFlags());
  };

  const resetTodaysProgress = () => {
    const iso = todayIso();
    const current = loadJourneyState();
    const nextCleared = { ...current.cleared };
    delete nextCleared[iso];
    patchJourneyState({ cleared: nextCleared });
  };

  const wipeAllJourneyState = () => {
    clearJourneyState();
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Developer</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.intro}>
          Device-local overrides for feature flags. These do not sync across devices and persist
          until reset.
        </Text>
        {FLAG_KEYS.map((k) => (
          <View key={k} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.flagName}>{k}</Text>
              <Text style={styles.flagDesc}>{FLAG_DESCRIPTIONS[k]}</Text>
            </View>
            <Switch
              value={flags[k]}
              onValueChange={(v) => toggle(k, v)}
              accessibilityLabel={`Toggle ${k}`}
              trackColor={{ false: colors.paperWarm, true: colors.accent }}
            />
          </View>
        ))}
        <Pressable
          onPress={reset}
          accessibilityRole="button"
          accessibilityLabel="Reset all flags"
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
        >
          <Text style={styles.resetBtnText}>Reset all flags</Text>
        </Pressable>
        <View style={styles.sectionDivider} />
        <Text style={styles.sectionTitle}>journey state</Text>
        <Text style={styles.intro}>
          Today's cleared record persists across launches. Use these to re-attempt a daily or wipe
          the whole journey for fresh-install QA.
        </Text>
        <Pressable
          onPress={resetTodaysProgress}
          accessibilityRole="button"
          accessibilityLabel="Reset today's progress"
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
        >
          <Text style={styles.resetBtnText}>Reset today's progress</Text>
        </Pressable>
        <Pressable
          onPress={wipeAllJourneyState}
          accessibilityRole="button"
          accessibilityLabel="Wipe all journey state"
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
        >
          <Text style={styles.resetBtnText}>Wipe all journey state</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
    paddingBottom: space.s3,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  backBtn: {
    paddingHorizontal: space.s2,
    paddingVertical: space.s2,
  },
  backBtnText: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    fontWeight: '600',
  },
  pressed: { opacity: 0.6 },
  title: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
  },
  scroll: {
    padding: space.s4,
    paddingBottom: space.s6,
    gap: space.s3,
  },
  intro: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginBottom: space.s3,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: space.s3,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    gap: space.s3,
  },
  rowText: { flex: 1 },
  flagName: {
    fontSize: type.bodyM,
    fontWeight: '600',
    color: colors.ink,
  },
  flagDesc: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginTop: 2,
  },
  resetBtn: {
    marginTop: space.s4,
    padding: space.s3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.warm,
    alignItems: 'center',
  },
  resetBtnText: {
    color: colors.warm,
    fontWeight: '700',
    letterSpacing: 0.3,
    fontSize: type.bodyM,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: colors.lineSoft,
    marginVertical: space.s4,
  },
  sectionTitle: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: space.s2,
  },
});
