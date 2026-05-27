/*
 * Swap your set — pick one of the preset pigment sets or jump to the
 * custom picker. Pass-locked sets kick to Studio Pass when the player
 * lacks the entitlement.
 *
 * Sets the activeSetId in journeyState and updates @afa/game-shell's
 * activePalette slot so every mode reads the new dock on next mount.
 */

import { setActivePalette } from '@afa/game-shell';
import { PIGMENT_SETS, PIGMENTS } from '@afa/paint-data';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { loadJourneyState, patchJourneyState } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

interface SwapSetProps {
  onOpenDrawer: () => void;
  onOpenCustomPicker: () => void;
  onOpenStudioPass: () => void;
}

export function SwapSet({ onOpenDrawer, onOpenCustomPicker, onOpenStudioPass }: SwapSetProps) {
  const [state, setState] = useState(() => loadJourneyState());

  const handleSelect = (setId: string) => {
    const set = PIGMENT_SETS.find((s) => s.id === setId);
    if (set == null) return;
    if (set.requiresPass && !state.hasPass) {
      onOpenStudioPass();
      return;
    }
    if (setId === 'studio-custom') {
      if (state.customSetPigments.length === 0) {
        onOpenCustomPicker();
        return;
      }
      setActivePalette(state.customSetPigments);
    } else if (set.pigments != null) {
      setActivePalette(set.pigments);
    }
    const next = patchJourneyState({ activeSetId: setId });
    setState(next);
  };

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onOpenDrawer}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.iconGlyph}>☰</Text>
        </Pressable>
        <Text style={styles.title}>Swap your set</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.intro}>
          {state.hasPass
            ? 'Studio Pass active — every set unlocked.'
            : 'Sets unlock with Studio Pass · 30 days free.'}
        </Text>
        {PIGMENT_SETS.map((set) => {
          const isActive = set.id === state.activeSetId;
          const isLocked = set.requiresPass && !state.hasPass;
          const pigmentIds =
            set.id === 'studio-custom' ? state.customSetPigments : (set.pigments ?? []);
          const swatches = pigmentIds
            .map((id) => PIGMENTS.find((p) => p.id === id))
            .filter((p): p is NonNullable<typeof p> => p != null);
          return (
            <Pressable
              key={set.id}
              onPress={() => handleSelect(set.id)}
              accessibilityRole="button"
              accessibilityLabel={`${set.name}${isLocked ? ', pass required' : ''}`}
              style={({ pressed }) => [
                styles.setCard,
                isActive && styles.setCardActive,
                isLocked && styles.setCardLocked,
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={styles.setHeaderRow}>
                <Text style={styles.setName}>{set.name}</Text>
                {isActive && <Text style={styles.activePill}>active</Text>}
                {isLocked && <Text style={styles.lockedPill}>pass</Text>}
              </View>
              <Text style={styles.setBlurb}>{set.description}</Text>
              <View style={styles.swatchRow}>
                {swatches.length === 0 ? (
                  <Text style={styles.emptyHint}>Pick your own pigments →</Text>
                ) : (
                  swatches.map((p, i) => (
                    <View
                      key={p.id}
                      style={[
                        styles.dollop,
                        {
                          backgroundColor: p.masstoneHex,
                          borderTopLeftRadius: 60 + ((i * 7) % 20),
                          borderTopRightRadius: 40 + ((i * 13) % 20),
                          borderBottomRightRadius: 55 + ((i * 5) % 20),
                          borderBottomLeftRadius: 45 + ((i * 11) % 20),
                        },
                      ]}
                      accessibilityLabel={p.name}
                    />
                  ))
                )}
              </View>
              {set.id === 'studio-custom' && (
                <Pressable
                  onPress={onOpenCustomPicker}
                  accessibilityRole="button"
                  accessibilityLabel="Edit Studio Mix"
                  style={({ pressed }) => [styles.editBtn, pressed && { opacity: 0.6 }]}
                >
                  <Text style={styles.editBtnText}>Edit pigments</Text>
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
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
    paddingBottom: space.s3,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  iconGlyph: { fontSize: 22, color: colors.ink, fontWeight: '600' },
  title: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
  },
  scroll: { padding: space.s4, gap: space.s3, paddingBottom: space.s6 },
  intro: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginBottom: space.s3,
    lineHeight: 18,
  },
  setCard: {
    backgroundColor: '#FFFFFF',
    padding: space.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  setCardActive: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  setCardLocked: {
    backgroundColor: colors.paperWarm,
  },
  setHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
  },
  setName: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
    flex: 1,
  },
  activePill: {
    fontSize: type.caption,
    color: colors.accent,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  lockedPill: {
    fontSize: type.caption,
    color: colors.inkQuiet,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  setBlurb: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    marginTop: space.s1,
    marginBottom: space.s3,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: space.s2,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  emptyHint: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    fontStyle: 'italic',
  },
  dollop: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  editBtn: {
    marginTop: space.s3,
    paddingVertical: space.s2,
    alignSelf: 'flex-start',
  },
  editBtnText: {
    fontSize: type.bodyS,
    color: colors.accent,
    fontWeight: '700',
  },
});
