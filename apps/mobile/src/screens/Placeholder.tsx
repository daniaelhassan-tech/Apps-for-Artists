/*
 * Generic placeholder — used by drawer routes whose real implementation
 * hasn't landed yet. Each route plugs its own title and copy. Removed as
 * each Phase 5+ screen replaces it.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '../theme';

interface PlaceholderProps {
  title: string;
  body: string;
  onOpenDrawer?: () => void;
}

export function Placeholder({ title, body, onOpenDrawer }: PlaceholderProps) {
  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        {onOpenDrawer && (
          <Pressable
            onPress={onOpenDrawer}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.iconGlyph}>☰</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.copy}>{body}</Text>
      </View>
    </View>
  );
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
    borderRadius: radius.pill,
  },
  iconGlyph: {
    fontSize: 22,
    color: colors.ink,
    fontWeight: '600',
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: space.s5,
  },
  title: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
    marginBottom: space.s3,
  },
  copy: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    lineHeight: type.bodyM * 1.5,
  },
});
