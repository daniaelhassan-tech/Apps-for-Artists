/*
 * Shell entry. Mode-agnostic — surfaces the registered modes in a small
 * selector and hosts the chosen one via game-shell's <ModeHost>. The
 * selector here is a placeholder; the real home / onboarding /
 * hamburger menu / My Studio / Settings / Studio Pass screens are
 * being built in another stream and will replace this surface.
 *
 * Modes never live in this file. App.tsx iterates ALL_MODES and renders
 * the manifest fields each one declares. Adding a new mode is one line
 * in modes/index.ts, not a change here.
 */

import { ModeHost } from '@afa/game-shell';
import type { GameMode } from '@afa/game-shell';
import { ALL_MODES } from '@afa/modes';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

/** Modes whose manifest.iapSku is set to this require Studio Pass. */
const STUDIO_PASS_SKU = 'studio-pass';

export default function App() {
  const [selected, setSelected] = useState<GameMode<unknown, unknown> | null>(null);
  if (ALL_MODES.length === 0) {
    throw new Error('No game modes registered — check modes/index.ts');
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root}>
          {selected == null ? (
            <ModeSelector modes={ALL_MODES} onPick={setSelected} />
          ) : (
            <View style={styles.modeContainer}>
              <Pressable
                style={styles.backBtn}
                onPress={() => setSelected(null)}
                accessibilityRole="button"
                accessibilityLabel="Back to mode selector"
              >
                <Text style={styles.backBtnText}>← Modes</Text>
              </Pressable>
              <ModeHost mode={selected} />
            </View>
          )}
        </SafeAreaView>
        <StatusBar style="auto" />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function ModeSelector({
  modes,
  onPick,
}: {
  modes: ReadonlyArray<GameMode<unknown, unknown>>;
  onPick: (mode: GameMode<unknown, unknown>) => void;
}) {
  return (
    <View style={styles.selector}>
      <Text style={styles.selectorHeading}>Apps for Artists</Text>
      <Text style={styles.selectorHint}>Pick a mode to start.</Text>
      <View style={styles.modeGrid}>
        {modes.map((mode) => {
          const requiresStudioPass = mode.manifest.iapSku === STUDIO_PASS_SKU;
          return (
            <Pressable
              key={mode.id}
              style={styles.modeCard}
              onPress={() => onPick(mode)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${mode.manifest.title}`}
            >
              <View style={styles.modeHeaderRow}>
                <Text style={styles.modeTitle}>{mode.manifest.title}</Text>
                {requiresStudioPass && (
                  <View style={styles.studioPassChip}>
                    <Text style={styles.studioPassChipText}>Studio Pass</Text>
                  </View>
                )}
              </View>
              <Text style={styles.modeDescription}>{mode.manifest.shortDescription}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  modeContainer: { flex: 1 },
  backBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignSelf: 'flex-start',
    margin: 12,
  },
  backBtnText: {
    fontSize: 14,
    color: '#6C645B',
  },
  selector: {
    flex: 1,
    backgroundColor: '#FAF7F2',
    padding: 24,
  },
  selectorHeading: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1F1B17',
    marginTop: 20,
  },
  selectorHint: {
    fontSize: 14,
    color: '#6C645B',
    marginTop: 4,
    marginBottom: 24,
  },
  modeGrid: {
    gap: 12,
  },
  modeCard: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8E0D4',
  },
  modeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  modeTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F1B17',
    flex: 1,
  },
  studioPassChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#7B4A1F',
  },
  studioPassChipText: {
    fontSize: 9,
    color: '#7B4A1F',
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  modeDescription: {
    fontSize: 13,
    color: '#6C645B',
    lineHeight: 18,
  },
});
