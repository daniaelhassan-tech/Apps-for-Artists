/*
 * Settings — currently a thin shell over the version label which 5-taps
 * into DevPanel. Real settings (privacy, account, notifications) land as
 * needed; this screen exists primarily as the dev-panel entrypoint.
 */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import appJson from '../../app.json';
import { colors, radius, space, type } from '../theme';

const APP_VERSION = (appJson as { expo?: { version?: string } }).expo?.version ?? 'unknown';

interface SettingsProps {
  onBack: () => void;
  onOpenDevPanel: () => void;
}

export function Settings({ onBack, onOpenDevPanel }: SettingsProps) {
  const [taps, setTaps] = useState(0);

  const handleVersionTap = () => {
    const next = taps + 1;
    if (next >= 5) {
      setTaps(0);
      onOpenDevPanel();
      return;
    }
    setTaps(next);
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
        <Text style={styles.title}>Settings</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>
            Settings will land as needed. For now this screen exists so the developer panel has an
            entrypoint.
          </Text>
        </View>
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
    flexGrow: 1,
  },
  placeholder: {
    backgroundColor: '#FFFFFF',
    padding: space.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  placeholderText: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    lineHeight: 18,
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
