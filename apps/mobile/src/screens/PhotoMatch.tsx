/*
 * Photo Match — mounts the photo-paint mode via ModeHost. The mode itself
 * lives in @afa/mode-photo-paint and is registered in modes/index.ts as
 * ALL_MODES[1].
 *
 * This screen only adds the top-chrome hamburger so testers can return to
 * other journey destinations.
 */

import { ModeHost } from '@afa/game-shell';
import { ALL_MODES } from '@afa/modes';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

const PHOTO_PAINT_ID = 'photo-paint';

interface PhotoMatchProps {
  onOpenDrawer: () => void;
}

export function PhotoMatch({ onOpenDrawer }: PhotoMatchProps) {
  const mode = ALL_MODES.find((m) => m.id === PHOTO_PAINT_ID);
  if (mode == null) {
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
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Photo Match unavailable</Text>
          <Text style={styles.errorBody}>
            The photo-paint mode is not registered. Check modes/index.ts.
          </Text>
        </View>
      </View>
    );
  }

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
        <Text style={styles.title}>Photo Match</Text>
      </View>
      <View style={styles.modeSurface}>
        <ModeHost mode={mode} />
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
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  iconGlyph: { fontSize: 22, color: colors.ink, fontWeight: '600' },
  title: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
  },
  modeSurface: { flex: 1 },
  errorBox: {
    margin: space.s4,
    padding: space.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.warm,
  },
  errorTitle: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.warm,
    marginBottom: space.s2,
  },
  errorBody: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    lineHeight: type.bodyM * 1.5,
  },
});
