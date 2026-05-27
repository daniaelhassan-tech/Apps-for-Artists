/*
 * Custom set picker — the player toggles pigments from the full PIGMENTS
 * library to assemble a Studio Mix. Persists to journeyState.customSetPigments
 * and, on save, activates the set via @afa/game-shell's activePalette.
 */

import { setActivePalette } from '@afa/game-shell';
import { PIGMENTS } from '@afa/paint-data';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { loadJourneyState, patchJourneyState } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

interface CustomSetPickerProps {
  onBack: () => void;
}

export function CustomSetPicker({ onBack }: CustomSetPickerProps) {
  const initial = loadJourneyState();
  const [selected, setSelected] = useState<string[]>(() => [...initial.customSetPigments]);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const save = () => {
    if (selected.length === 0) {
      onBack();
      return;
    }
    patchJourneyState({
      customSetPigments: selected,
      activeSetId: 'studio-custom',
    });
    setActivePalette(selected);
    onBack();
  };

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Cancel and go back"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Studio Mix</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.intro}>
          Tap pigments to add or remove them. {selected.length} selected.
        </Text>
        <View style={styles.grid}>
          {PIGMENTS.map((p, i) => {
            const isSelected = selected.includes(p.id);
            return (
              <Pressable
                key={p.id}
                onPress={() => toggle(p.id)}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}${isSelected ? ', selected' : ''}`}
                style={({ pressed }) => [
                  styles.tile,
                  isSelected && styles.tileSelected,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <View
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
                />
                <Text style={styles.tileName}>{p.name}</Text>
                <Text style={styles.tileSub}>{p.id}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Pressable
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel="Save Studio Mix"
          disabled={selected.length === 0}
          style={({ pressed }) => [
            styles.saveBtn,
            selected.length === 0 && styles.saveBtnDisabled,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Text style={styles.saveBtnText}>
            {selected.length === 0 ? 'Pick at least one' : `Save (${selected.length})`}
          </Text>
        </Pressable>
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
    paddingBottom: space.s3,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  backBtn: {
    paddingHorizontal: space.s2,
    paddingVertical: space.s2,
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
  scroll: {
    padding: space.s4,
    paddingBottom: space.s6,
  },
  intro: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginBottom: space.s3,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s3,
  },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    padding: space.s3,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  tileSelected: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  dollop: {
    width: 44,
    height: 44,
    marginBottom: space.s2,
  },
  tileName: {
    fontSize: type.bodyS,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
  tileSub: {
    fontSize: 10,
    color: colors.inkQuiet,
  },
  footer: {
    padding: space.s4,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  saveBtn: {
    backgroundColor: colors.accent,
    paddingVertical: space.s3,
    borderRadius: 999,
    alignItems: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: colors.paperWarm,
  },
  saveBtnText: {
    color: colors.paper,
    fontWeight: '700',
    fontSize: type.bodyM,
  },
});
