/*
 * Free Mix — open color-match with a fresh seeded target, no daily
 * attempts cap, and the "↺ new card" affordance enabled so the player
 * can roll new targets at will. The dock is the player's active palette
 * (same source as Today's Mix); the lesson does not contribute to the
 * streak.
 *
 * Component / Drawer route name stays `FreePractice` for code stability;
 * user-facing copy is "Free mix" (renamed 2026-05-29 per Dania).
 */

import { getActivePalette } from '@afa/game-shell';
import {
  ColorMatchScreen,
  initialColorMatchState,
  type ColorMatchState,
} from '@afa/mode-color-match';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

interface FreePracticeProps {
  onBack: () => void;
}

export function FreePractice({ onBack }: FreePracticeProps) {
  const seed = useMemo(() => Math.floor(Math.random() * 2 ** 31), []);
  const [state, setState] = useState<ColorMatchState>(() => initialColorMatchState(seed));
  const [palette, setPalette] = useState<readonly string[]>(() => getActivePalette());

  // Refresh the palette every time the player returns from SwapSet etc.
  useFocusEffect(
    useCallback(() => {
      setPalette(getActivePalette());
    }, []),
  );

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to Practice"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.backBtnText}>← Practice</Text>
        </Pressable>
        <Text style={styles.title}>Free mix</Text>
      </View>
      <View style={styles.mixSurface}>
        <ColorMatchScreen
          state={state}
          onStateChange={setState}
          onComplete={() => {
            /* Free practice has no completion event — players roll new cards. */
          }}
          paletteSubsetIds={palette}
          allowNewTarget
        />
      </View>
    </View>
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
    paddingBottom: space.s2,
  },
  backBtn: {
    paddingHorizontal: space.s2,
    paddingVertical: space.s2,
    borderRadius: radius.pill,
  },
  backBtnText: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    fontWeight: '600',
  },
  title: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
  },
  mixSurface: { flex: 1 },
});
