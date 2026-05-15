/*
 * Shell entry. Per CLAUDE.md architecture, this file is mode-agnostic — it
 * picks the first registered mode from @afa/mode-color-match (the only one
 * today) and renders it. When more modes ship, a real selector lands here
 * that iterates the registry instead of hardcoding the first one.
 */

import { colorMatch } from '@afa/mode-color-match';
import type { ColorMatchScore, ColorMatchState } from '@afa/mode-color-match';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const ACTIVE_MODE = colorMatch;
const INITIAL_SEED = 0xc0_10_4_a7; // fixed seed for v0; later: per-session

export default function App() {
  const [state, setState] = useState<ColorMatchState>(() => ACTIVE_MODE.initialState(INITIAL_SEED));
  const handleComplete = useCallback((finalScore: ColorMatchScore) => {
    // v0: no completion routing yet; log for diagnostic.
    // eslint-disable-next-line no-console
    console.log('[mode complete]', ACTIVE_MODE.id, finalScore);
  }, []);

  const ModeComponent = ACTIVE_MODE.Component;
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root}>
          <ModeComponent state={state} onStateChange={setState} onComplete={handleComplete} />
        </SafeAreaView>
        <StatusBar style="auto" />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
