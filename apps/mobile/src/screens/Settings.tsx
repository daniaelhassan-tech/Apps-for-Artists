/*
 * Settings — thin shell that exposes three dev affordances for testing
 * the journey flows (Dania 2026-05-29):
 *
 *   1. Clear cache       — wipe MMKV (journey, per-mode, flags,
 *                          active palette, day offset) so the next
 *                          launch behaves like a fresh install.
 *   2. Advance one day   — bump the dev day-offset by +1 so today's
 *                          target rotates without waiting on the clock.
 *   3. Fake 14-day streak — populate the last 14 days of journeyState
 *                          with synthetic ClearedDays + set streak = 14.
 *
 * The 5-tap-on-version → DevPanel back-door is still here for the deeper
 * feature-flag toggles.
 */

import { clearActivePalette, clearState, resetFlagOverrides } from '@afa/game-shell';
import { MMKV } from 'react-native-mmkv';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import appJson from '../../app.json';
import { targetForDate } from '../data/dailyTargets';
import { clearDayOffset, getDayOffset, setDayOffset, todayIso } from '../lib/date';
import {
  clearJourneyState,
  loadJourneyState,
  patchJourneyState,
  saveJourneyState,
  type ClearedDay,
} from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

const APP_VERSION = (appJson as { expo?: { version?: string } }).expo?.version ?? 'unknown';

const PHOTO_PAINT_ID = 'photo-paint';
const COLOR_MATCH_ID = 'color-match';

interface SettingsProps {
  onBack: () => void;
  onOpenDevPanel: () => void;
}

export function Settings({ onBack, onOpenDevPanel }: SettingsProps) {
  const [taps, setTaps] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [offset, setOffset] = useState<number>(() => getDayOffset());

  const handleVersionTap = () => {
    const next = taps + 1;
    if (next >= 5) {
      setTaps(0);
      onOpenDevPanel();
      return;
    }
    setTaps(next);
  };

  const flash = useCallback((msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus(null), 2500);
  }, []);

  const handleClearCache = useCallback(() => {
    Alert.alert(
      'Clear cache?',
      'Wipes journey state, per-mode state, palette, flags, and the dev day-offset. Next launch behaves like a fresh install.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            clearJourneyState();
            clearActivePalette();
            clearState(COLOR_MATCH_ID);
            clearState(PHOTO_PAINT_ID);
            resetFlagOverrides();
            clearDayOffset();
            // Belt-and-suspenders: any unscoped MMKV instance gets wiped too.
            try {
              new MMKV().clearAll();
            } catch {
              /* default instance may not be initialized; ignore */
            }
            setOffset(0);
            flash('Cache cleared.');
          },
        },
      ],
    );
  }, [flash]);

  const handleAdvanceDay = useCallback(() => {
    const next = getDayOffset() + 1;
    setDayOffset(next);
    setOffset(next);
    flash(`Advanced. Today is now ${todayIso()}.`);
  }, [flash]);

  const handleFakeStreak = useCallback(() => {
    const today = todayIso();
    const journey = loadJourneyState();
    const cleared = { ...journey.cleared };
    // Walk backwards 14 days from today; write a synthetic ClearedDay
    // for each. The hex used is the daily target's hex so the calendar
    // smear reads naturally; attempts is a one-entry array of the same.
    const base = new Date(`${today}T00:00:00`);
    for (let i = 0; i < 14; i++) {
      const d = new Date(base.getTime() - i * 86_400_000);
      const iso = todayIsoFromDate(d);
      const target = targetForDate(iso);
      const day: ClearedDay = {
        bestDeltaE: 2.5,
        bestHex: target.hex,
        attempts: [target.hex],
      };
      cleared[iso] = day;
    }
    saveJourneyState({ ...journey, cleared, streak: 14 });
    patchJourneyState({}); // re-trigger any side effects
    flash('Faked a 14-day streak.');
  }, [flash]);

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
        <Text style={styles.title}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.sectionLabel}>dev tools</Text>

        <DevAction
          title="Clear cache"
          body="Wipe journey state, palette, flags, and per-mode state. Next launch = fresh install."
          onPress={handleClearCache}
        />

        <DevAction
          title="Advance one day"
          body={
            offset === 0
              ? "Bump today's date forward by one day. Rotates the daily target without waiting."
              : `Currently advanced ${offset} day${offset === 1 ? '' : 's'}. Tap to advance another.`
          }
          onPress={handleAdvanceDay}
        />

        <DevAction
          title="Fake a 14-day streak"
          body="Populate the last 14 days as cleared with today's-style swatches. Sets streak = 14."
          onPress={handleFakeStreak}
        />

        {status != null && (
          <View style={styles.statusToast}>
            <Text style={styles.statusText}>{status}</Text>
          </View>
        )}
      </ScrollView>

      <Pressable
        onPress={handleVersionTap}
        accessibilityRole="button"
        accessibilityLabel={`Version ${APP_VERSION}`}
        style={styles.versionRow}
      >
        <Text style={styles.versionLabel}>version {APP_VERSION}</Text>
      </Pressable>
    </View>
  );
}

function DevAction({ title, body, onPress }: { title: string; body: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
    >
      <Text style={styles.actionTitle}>{title}</Text>
      <Text style={styles.actionBody}>{body}</Text>
    </Pressable>
  );
}

/**
 * Build a YYYY-MM-DD from a Date in local time. Mirrors `todayIso(d)` —
 * we keep a local helper so the fake-streak walker isn't subject to the
 * dev day-offset that `todayIso()` applies (we want real calendar dates).
 */
function todayIsoFromDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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
  backBtn: { paddingHorizontal: space.s2, paddingVertical: space.s2 },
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
    gap: space.s3,
    flexGrow: 1,
  },
  sectionLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: space.s1,
  },
  actionCard: {
    backgroundColor: '#FFFFFF',
    padding: space.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  actionTitle: {
    fontSize: type.bodyL,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: space.s1,
  },
  actionBody: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    lineHeight: 18,
  },
  statusToast: {
    backgroundColor: colors.accent,
    paddingHorizontal: space.s4,
    paddingVertical: space.s2,
    borderRadius: 999,
    alignSelf: 'center',
    marginTop: space.s3,
  },
  statusText: {
    color: colors.paper,
    fontSize: type.bodyS,
    fontWeight: '700',
  },
  versionRow: {
    alignItems: 'center',
    paddingVertical: space.s4,
  },
  versionLabel: {
    fontSize: type.caption,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkQuiet,
  },
});
