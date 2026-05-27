/*
 * Value lesson — same mixing surface as Today's Mix, but:
 *   - Target is a curated mid-grey (no chroma; value-only).
 *   - No streak contribution; no persisted clear record.
 *   - Lesson title in the chrome.
 *
 * Follow-up: restrict the dock to White + Black + Ultramarine. The
 * dock-source change has to happen inside ColorMatchScreen / activePalette
 * — same follow-up that gates TodaysMix's Carder restriction.
 */

import {
  ColorMatchScreen,
  colorMatchStateForTarget,
  type ColorMatchState,
} from '@afa/mode-color-match';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

interface ValueLessonProps {
  onBack: () => void;
}

const VALUE_TARGETS = [
  { name: 'Mid grey', hex: '#807C76' },
  { name: 'Deep grey', hex: '#4D4A45' },
  { name: 'Soft grey', hex: '#BDB9B0' },
];

export function ValueLesson({ onBack }: ValueLessonProps) {
  const target = VALUE_TARGETS[0];
  const externalTarget = useMemo(() => ({ hex: target.hex, recipe: [] as never[] }), [target.hex]);

  const [state, setState] = useState<ColorMatchState>(() =>
    colorMatchStateForTarget(externalTarget),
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
        <Text style={styles.title}>Value · {target.name}</Text>
      </View>
      <View style={styles.mixSurface}>
        <ColorMatchScreen
          state={state}
          onStateChange={setState}
          onComplete={() => {
            /* Practice does not contribute to streak; no-op. */
          }}
          externalTarget={externalTarget}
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
  backBtn: { paddingHorizontal: space.s2, paddingVertical: space.s2, borderRadius: radius.pill },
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
