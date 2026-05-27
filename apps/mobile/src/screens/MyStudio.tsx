/*
 * My Studio — the player's persistent surface. Lives under the Studio orb
 * on Home and under the My Studio drawer entry.
 *
 * Sections (top to bottom):
 *   1. Header — "Studio · since <startDate>".
 *   2. Streak smear (full-width).
 *   3. Painted month calendar (same component as Home, full month view).
 *   4. My Paintings — grid of Photo Paint outputs (empty state in v1).
 *   5. My Pigments — active palette dollops with a + → swap-set.
 *   6. Master Palettes — dimmed grid, "coming soon."
 */

import { getActivePalette } from '@afa/game-shell';
import { PIGMENTS } from '@afa/paint-data';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Calendar } from '../components/Calendar';
import { StreakSmear } from '../components/StreakSmear';
import { todayIso } from '../lib/date';
import { loadJourneyState, type JourneyState } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

interface MyStudioProps {
  onOpenDrawer: () => void;
  onOpenSwapSet: () => void;
}

export function MyStudio({ onOpenDrawer, onOpenSwapSet }: MyStudioProps) {
  const [state] = useState<JourneyState>(() => loadJourneyState());
  const iso = todayIso();
  const palette = getActivePalette();
  const pigmentDetails = palette
    .map((id) => PIGMENTS.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => p != null);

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
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.heading}>Studio</Text>
        <Text style={styles.subheading}>since {iso.slice(0, 7)}</Text>

        <View style={styles.smearWrap}>
          <StreakSmear streak={state.streak} height={22} />
        </View>

        <SectionLabel>painted this month</SectionLabel>
        <View style={styles.calendarWrap}>
          <Calendar currentIso={iso} cleared={state.cleared} />
        </View>

        <SectionLabel>my paintings</SectionLabel>
        <View style={styles.paintingsEmpty}>
          <Text style={styles.emptyCopy}>
            Your Photo Match outputs will land here. Take a photo from the Photo Match entry to
            start the gallery.
          </Text>
        </View>

        <SectionLabel>my pigments</SectionLabel>
        <View style={styles.pigmentsRow}>
          {pigmentDetails.map((p, i) => (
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
          ))}
          <Pressable
            onPress={onOpenSwapSet}
            accessibilityRole="button"
            accessibilityLabel="Swap your set"
            style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.addBtnText}>+</Text>
          </Pressable>
        </View>

        <SectionLabel>master palettes</SectionLabel>
        <View style={styles.masterGrid}>
          {['Old Masters', 'Carder', 'Daniel Smith', 'Golden'].map((name) => (
            <View key={name} style={styles.masterTile}>
              <Text style={styles.masterTileText}>{name}</Text>
              <Text style={styles.soonPill}>coming soon</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  topChrome: {
    flexDirection: 'row',
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  iconGlyph: { fontSize: 22, color: colors.ink, fontWeight: '600' },
  scroll: { padding: space.s4, paddingTop: space.s2, paddingBottom: space.s6 },
  heading: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  subheading: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    marginTop: 0,
    marginBottom: space.s3,
  },
  smearWrap: { marginBottom: space.s3 },
  sectionLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: space.s3,
    marginBottom: space.s2,
  },
  calendarWrap: {
    backgroundColor: colors.paperWarm,
    padding: space.s4,
    borderRadius: radius.card,
  },
  paintingsEmpty: {
    padding: space.s4,
    backgroundColor: colors.paperWarm,
    borderRadius: radius.card,
  },
  emptyCopy: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    lineHeight: 18,
  },
  pigmentsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s3,
    padding: space.s4,
    backgroundColor: colors.paperWarm,
    borderRadius: radius.card,
    alignItems: 'center',
  },
  dollop: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  addBtnText: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.accent,
  },
  masterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s3,
  },
  masterTile: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: space.s3,
    borderRadius: radius.card,
    backgroundColor: colors.paperWarm,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  masterTileText: {
    fontSize: type.bodyM,
    fontWeight: '700',
    color: colors.inkQuiet,
  },
  soonPill: {
    marginTop: space.s1,
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});
