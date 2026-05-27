/*
 * Shell entry. Hosts the Journey shell — a native-stack navigator that
 * routes between Orientation (one-shot first launch), Home (placeholder
 * until Phase 3), and the mode-host surface. Modes never live in this
 * file; ALL_MODES is iterated by the in-shell Home placeholder until the
 * real Home/hamburger/My-Studio screens land.
 */

import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ModeHost } from '@afa/game-shell';
import type { GameMode } from '@afa/game-shell';
import { ALL_MODES } from '@afa/modes';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Orientation } from './src/screens/Orientation';
import { loadJourneyState } from './src/lib/journeyState';
import { colors, space, type as typeTokens, radius } from './src/theme';

type RootStackParamList = {
  Orientation: undefined;
  Home: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

const STUDIO_PASS_SKU = 'studio-pass';

export default function App() {
  if (ALL_MODES.length === 0) {
    throw new Error('No game modes registered — check modes/index.ts');
  }

  const initialState = loadJourneyState();
  const initialRoute: keyof RootStackParamList = initialState.orientationDone
    ? 'Home'
    : 'Orientation';

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <NavigationContainer>
          <Stack.Navigator
            initialRouteName={initialRoute}
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}
          >
            <Stack.Screen name="Orientation">
              {({ navigation }) => (
                <SafeAreaView style={styles.root}>
                  <Orientation onBegin={() => navigation.replace('Home')} />
                </SafeAreaView>
              )}
            </Stack.Screen>
            <Stack.Screen name="Home" component={HomePlaceholder} />
          </Stack.Navigator>
        </NavigationContainer>
        <StatusBar style="auto" />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/*
 * Placeholder Home — preserves the existing mode-selector UX so the app is
 * still usable end-to-end while Phase 3 (real Home) is in flight. Replaced
 * entirely when the journey Home screen lands.
 */
function HomePlaceholder() {
  const [selected, setSelected] = useState<GameMode<unknown, unknown> | null>(null);

  return (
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
  root: { flex: 1, backgroundColor: colors.paper },
  modeContainer: { flex: 1 },
  backBtn: {
    paddingHorizontal: space.s3 + 2,
    paddingVertical: space.s2,
    alignSelf: 'flex-start',
    margin: space.s3,
  },
  backBtnText: {
    fontSize: typeTokens.bodyS + 1,
    color: colors.inkQuiet,
  },
  selector: {
    flex: 1,
    backgroundColor: colors.paper,
    padding: space.s5 - 8,
  },
  selectorHeading: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.ink,
    marginTop: space.s4,
  },
  selectorHint: {
    fontSize: typeTokens.bodyS + 1,
    color: colors.inkQuiet,
    marginTop: space.s1,
    marginBottom: space.s5 - 8,
  },
  modeGrid: { gap: space.s3 },
  modeCard: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: '#E8E0D4',
  },
  modeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    marginBottom: space.s1,
  },
  modeTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
    flex: 1,
  },
  studioPassChip: {
    paddingHorizontal: space.s2,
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
    fontSize: typeTokens.bodyS,
    color: colors.inkQuiet,
    lineHeight: 18,
  },
});
