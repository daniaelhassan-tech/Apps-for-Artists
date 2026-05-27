/*
 * Shell entry. Mounts the photo-paint mode directly — single-mode preview
 * for the photo-paint prototype. The overall app-level UX (home screen,
 * mode selector, progression) is being worked out in a separate stream.
 * When that lands, this file goes back to hosting a registry-aware home.
 */

import { ModeHost } from '@afa/game-shell';
import { ALL_MODES } from '@afa/modes';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const ACTIVE_MODE = ALL_MODES.find((m) => m.id === 'photo-paint') ?? ALL_MODES[0];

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
