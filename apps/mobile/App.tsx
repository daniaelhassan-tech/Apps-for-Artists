/*
 * Shell entry. Mode-agnostic — picks the first registered mode from
 * the ALL_MODES registry and hosts it via game-shell's <ModeHost>.
 * Persistence and seed wiring live in ModeHost; this file just mounts.
 *
 * When more than one mode exists, a selector lands here that iterates
 * the registry instead of hardcoding the first entry.
 */

import { ModeHost } from '@afa/game-shell';
import { ALL_MODES } from '@afa/modes';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const ACTIVE_MODE = ALL_MODES[0];

export default function App() {
  if (ACTIVE_MODE == null) {
    throw new Error('No game modes registered — check modes/index.ts');
  }
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root}>
          <ModeHost mode={ACTIVE_MODE} />
        </SafeAreaView>
        <StatusBar style="auto" />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
